import { Injectable, ConflictException, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';

const LOCK_TTL_SECONDS = 600; // 10 minutes

@Injectable()
export class SeatLockService {
  private readonly logger = new Logger(SeatLockService.name);

  constructor(@InjectRedis() private readonly redis: Redis) {}

  // ─── Lock Key Format ────────────────────────────────────────────────────────
  // Key: seat:{showId}:{seatId}
  // Value: userId (who locked it)
  // TTL: 600 seconds (10 minutes)

  private lockKey(showId: string, seatId: string): string {
    return `seat:${showId}:${seatId}`;
  }

  // ─── Lock a single seat ─────────────────────────────────────────────────────
  // Uses NX (only set if not exists) to prevent race conditions
  async lockSeat(showId: string, seatId: string, userId: string): Promise<boolean> {
    const key = this.lockKey(showId, seatId);

    // SET key value NX EX ttl
    // NX = Only set if key does NOT exist (atomic check + set)
    // EX = Expire after TTL seconds
    const result = await this.redis.set(key, userId, 'EX', LOCK_TTL_SECONDS, 'NX');

    // result is 'OK' if set, null if key already exists
    return result === 'OK';
  }

  // ─── Lock multiple seats atomically ────────────────────────────────────────
  // Uses Redis pipeline to lock all seats in one round-trip
  // If ANY seat fails to lock, releases all already-locked seats
  async lockSeats(showId: string, seatIds: string[], userId: string): Promise<void> {
    const lockedSoFar: string[] = [];

    for (const seatId of seatIds) {
      const success = await this.lockSeat(showId, seatId, userId);

      if (!success) {
        // Check who has the lock
        const existingLock = await this.getLockedBy(showId, seatId);

        // Rollback — release all seats we already locked
        if (lockedSoFar.length > 0) {
          await this.unlockSeats(showId, lockedSoFar, userId);
          this.logger.log(`Rolled back ${lockedSoFar.length} seats for user ${userId}`);
        }

        throw new ConflictException(
          existingLock === userId
            ? `Seat ${seatId} is already locked by you`
            : `Seat ${seatId} is already taken. Please select a different seat.`,
        );
      }

      lockedSoFar.push(seatId);
    }

    this.logger.log(`Locked ${seatIds.length} seats for user ${userId} in show ${showId}`);
  }

  // ─── Unlock seats ───────────────────────────────────────────────────────────
  // Only the user who locked can unlock
  async unlockSeats(showId: string, seatIds: string[], userId: string): Promise<void> {
    const pipeline = this.redis.pipeline();

    for (const seatId of seatIds) {
      const key = this.lockKey(showId, seatId);

      // Check ownership before deleting — Lua script for atomicity
      // This prevents a user from unlocking another user's seat
      pipeline.eval(
        `
        local val = redis.call('GET', KEYS[1])
        if val == ARGV[1] then
          return redis.call('DEL', KEYS[1])
        else
          return 0
        end
        `,
        1,
        key,
        userId,
      );
    }

    await pipeline.exec();
    this.logger.log(`Unlocked ${seatIds.length} seats for user ${userId}`);
  }

  // ─── Admin force-unlock ─────────────────────────────────────────────────────
  async forceUnlockSeats(showId: string, seatIds: string[]): Promise<void> {
    const keys = seatIds.map(id => this.lockKey(showId, id));
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }

  // ─── Check if seat is locked ────────────────────────────────────────────────
  async isSeatLocked(showId: string, seatId: string): Promise<boolean> {
    const key = this.lockKey(showId, seatId);
    const result = await this.redis.exists(key);
    return result === 1;
  }

  // ─── Get who locked a seat ──────────────────────────────────────────────────
  async getLockedBy(showId: string, seatId: string): Promise<string | null> {
    const key = this.lockKey(showId, seatId);
    return this.redis.get(key);
  }

  // ─── Get all locked seats for a show ───────────────────────────────────────
  async getLockedSeatsForShow(showId: string): Promise<Record<string, string>> {
    // Scan for all keys matching seat:{showId}:*
    const pattern = `seat:${showId}:*`;
    const keys = await this.scanKeys(pattern);

    if (keys.length === 0) return {};

    // Get all values in one pipeline call
    const pipeline = this.redis.pipeline();
    keys.forEach(key => pipeline.get(key));
    const results = await pipeline.exec();

    const lockedMap: Record<string, string> = {};
    keys.forEach((key, i) => {
      const seatId = key.replace(`seat:${showId}:`, '');
      const userId = results?.[i]?.[1] as string;
      if (userId) lockedMap[seatId] = userId;
    });

    return lockedMap;
  }

  // ─── Get TTL remaining for a seat lock ─────────────────────────────────────
  async getLockTTL(showId: string, seatId: string): Promise<number> {
    const key = this.lockKey(showId, seatId);
    return this.redis.ttl(key); // Returns seconds remaining, -2 if key doesn't exist
  }

  // ─── Extend lock TTL (e.g. user is still active) ───────────────────────────
  async extendLock(showId: string, seatId: string, userId: string): Promise<boolean> {
    const key = this.lockKey(showId, seatId);
    const currentHolder = await this.redis.get(key);

    if (currentHolder !== userId) return false;

    await this.redis.expire(key, LOCK_TTL_SECONDS);
    return true;
  }

  // ─── Helper: scan all keys matching pattern ─────────────────────────────────
  private async scanKeys(pattern: string): Promise<string[]> {
    const keys: string[] = [];
    let cursor = '0';

    do {
      const [newCursor, found] = await this.redis.scan(
        cursor, 'MATCH', pattern, 'COUNT', 100
      );
      cursor = newCursor;
      keys.push(...found);
    } while (cursor !== '0');

    return keys;
  }
}