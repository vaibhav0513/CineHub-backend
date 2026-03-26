import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Seat, SeatStatus, SeatType } from './entities/seat.entity';
import { SeatLayout } from './entities/seat-layout.entity';
import { SeatLockService } from './seat-lock.service';
import { SeatsGateway } from './seats.gateway';
import { LockSeatsDto, UnlockSeatsDto } from './dto/lock-seats.dto';

@Injectable()
export class SeatsService {
  private readonly logger = new Logger(SeatsService.name);

  constructor(
    @InjectRepository(Seat)
    private seatsRepository: Repository<Seat>,

    @InjectRepository(SeatLayout)
    private layoutRepository: Repository<SeatLayout>,

    private seatLockService: SeatLockService,
    private seatsGateway: SeatsGateway,
  ) {}

  // ─── Get seat map for a show ─────────────────────────────────────────────────
  // Returns seats with their current status (available/booked/locked)
  async getSeatMap(showId: string) {
    // 1. Get all seats for this show from PostgreSQL
    const seats = await this.seatsRepository.find({
      where: { showId },
      order: { row: 'ASC', col: 'ASC' },
    });

    if (seats.length === 0) {
      throw new NotFoundException(`No seats found for show ${showId}`);
    }

    // 2. Get currently locked seats from Redis
    const lockedSeats = await this.seatLockService.getLockedSeatsForShow(showId);

    // 3. Merge DB status with Redis lock status
    const seatsWithLockStatus = seats.map(seat => {
      const seatLabel = `${seat.row}${seat.col}`;
      const isLocked = !!lockedSeats[seatLabel];
      const lockedBy = lockedSeats[seatLabel];

      return {
        id: seat.id,
        seatLabel,
        row: seat.row,
        col: seat.col,
        type: seat.type,
        price: Number(seat.price),
        // Status priority: BOOKED (DB) > LOCKED (Redis) > AVAILABLE
        status:
          seat.status === SeatStatus.BOOKED
            ? 'BOOKED'
            : isLocked
              ? 'LOCKED'
              : 'AVAILABLE',
        isLockedByCurrentUser: false, // Frontend sets this based on userId
      };
    });

    // 4. Group by rows for easier frontend rendering
    const rows = [...new Set(seatsWithLockStatus.map(s => s.row))];
    const groupedByRow = rows.reduce((acc, row) => {
      acc[row] = seatsWithLockStatus.filter(s => s.row === row);
      return acc;
    }, {} as Record<string, typeof seatsWithLockStatus>);

    return {
      showId,
      totalSeats: seats.length,
      availableSeats: seatsWithLockStatus.filter(s => s.status === 'AVAILABLE').length,
      lockedSeats: Object.keys(lockedSeats).length,
      bookedSeats: seats.filter(s => s.status === SeatStatus.BOOKED).length,
      rows: groupedByRow,
      viewers: this.seatsGateway.getViewerCount(showId),
    };
  }

  // ─── Lock seats ──────────────────────────────────────────────────────────────
  async lockSeats(dto: LockSeatsDto, userId: string) {
    const { showId, seatIds } = dto;

    // 1. Check all requested seats exist in DB and are not permanently booked
    const seats = await this.seatsRepository.find({
      where: seatIds.map(label => {
        const row = label.charAt(0);
        const col = parseInt(label.slice(1));
        return { showId, row, col };
      }),
    });

    if (seats.length !== seatIds.length) {
      throw new BadRequestException('One or more seat IDs are invalid');
    }

    const alreadyBooked = seats.filter(s => s.status === SeatStatus.BOOKED);
    if (alreadyBooked.length > 0) {
      const labels = alreadyBooked.map(s => `${s.row}${s.col}`).join(', ');
      throw new BadRequestException(`Seats ${labels} are already permanently booked`);
    }

    // 2. Lock in Redis with 10 min TTL — throws ConflictException if any seat taken
    await this.seatLockService.lockSeats(showId, seatIds, userId);

    // 3. Broadcast to all clients watching this show via WebSocket
    this.seatsGateway.broadcastSeatLocked(showId, seatIds, userId);

    // 4. Get TTL for response
    const ttl = await this.seatLockService.getLockTTL(showId, seatIds[0]);

    return {
      locked: true,
      showId,
      seatIds,
      expiresInSeconds: ttl,
      message: `${seatIds.length} seat(s) locked for 10 minutes`,
    };
  }

  // ─── Unlock seats ────────────────────────────────────────────────────────────
  async unlockSeats(dto: UnlockSeatsDto, userId: string) {
    const { showId, seatIds } = dto;

    await this.seatLockService.unlockSeats(showId, seatIds, userId);

    // Broadcast unlock to all clients
    this.seatsGateway.broadcastSeatUnlocked(showId, seatIds);

    return {
      unlocked: true,
      showId,
      seatIds,
      message: `${seatIds.length} seat(s) released`,
    };
  }

  // ─── Mark seats as permanently booked (called after payment) ─────────────────
  async confirmBooking(showId: string, seatIds: string[], userId: string) {
    // 1. Update seat status to BOOKED in PostgreSQL
    for (const seatLabel of seatIds) {
      const row = seatLabel.charAt(0);
      const col = parseInt(seatLabel.slice(1));
      await this.seatsRepository.update(
        { showId, row, col },
        { status: SeatStatus.BOOKED },
      );
    }

    // 2. Remove from Redis (no longer needed — DB is source of truth now)
    await this.seatLockService.forceUnlockSeats(showId, seatIds);

    // 3. Broadcast permanent booking to all clients
    this.seatsGateway.broadcastSeatBooked(showId, seatIds);

    this.logger.log(`Confirmed booking: ${seatIds.join(', ')} in show ${showId}`);
  }

  // ─── Generate seats for a show from layout ──────────────────────────────────
  // Called when a new show is created
  async generateSeatsForShow(showId: string, venueId: string) {
    // Get the venue layout
    const layout = await this.layoutRepository.findOne({ where: { venueId } });
    if (!layout) throw new NotFoundException(`Layout not found for venue ${venueId}`);

    const seats: Partial<Seat>[] = [];
    const rows = Object.keys(layout.rowTypeMap).sort();

    for (const row of rows) {
      const seatType = layout.rowTypeMap[row] as SeatType;
      const price = layout.priceConfig[seatType];

      for (let col = 1; col <= layout.totalCols; col++) {
        // Skip aisle columns
        if (layout.aisleColumns.includes(col)) continue;

        // Skip pre-blocked seats
        const seatLabel = `${row}${col}`;
        const isBlocked = layout.blockedSeats.includes(seatLabel);

        seats.push({
          showId,
          row,
          col,
          type: seatType,
          price,
          status: isBlocked ? SeatStatus.BLOCKED : SeatStatus.AVAILABLE,
        });
      }
    }

    // Bulk insert all seats at once
    await this.seatsRepository.insert(seats);

    this.logger.log(`Generated ${seats.length} seats for show ${showId}`);
    return { generated: seats.length, showId };
  }

  // ─── Get seat availability summary ──────────────────────────────────────────
  async getAvailabilitySummary(showId: string) {
    const seats = await this.seatsRepository.find({ where: { showId } });
    const lockedSeats = await this.seatLockService.getLockedSeatsForShow(showId);

    const summary = {
      RECLINER: { total: 0, available: 0, locked: 0, booked: 0, price: 0 },
      PREMIUM: { total: 0, available: 0, locked: 0, booked: 0, price: 0 },
      STANDARD: { total: 0, available: 0, locked: 0, booked: 0, price: 0 },
    };

    for (const seat of seats) {
      const label = `${seat.row}${seat.col}`;
      const type = seat.type as SeatType;
      summary[type].total++;
      summary[type].price = Number(seat.price);

      if (seat.status === SeatStatus.BOOKED) {
        summary[type].booked++;
      } else if (lockedSeats[label]) {
        summary[type].locked++;
      } else if (seat.status === SeatStatus.AVAILABLE) {
        summary[type].available++;
      }
    }

    return { showId, summary };
  }
}