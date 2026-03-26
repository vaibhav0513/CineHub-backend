import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeatsController } from './seats.controller';
import { SeatsService } from './seats.service';
import { SeatLockService } from './seat-lock.service';
import { SeatsGateway } from './seats.gateway';
import { Seat } from './entities/seat.entity';
import { SeatLayout } from './entities/seat-layout.entity';

@Module({
  imports: [
    // Register both entities so repositories can be injected
    TypeOrmModule.forFeature([Seat, SeatLayout]),
  ],
  controllers: [SeatsController],
  providers: [
    SeatsService,
    SeatLockService,  // Redis TTL locking — your CV talking point
    SeatsGateway,     // WebSocket real-time broadcast
  ],
  exports: [
    SeatsService,     // Export so BookingsModule can call confirmBooking()
    SeatLockService,  // Export so BookingsModule can verify locks before payment
  ],
})
export class SeatsModule {}