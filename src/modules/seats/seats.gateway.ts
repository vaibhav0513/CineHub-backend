import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';

// WebSocket events enum — keeps event names consistent
export enum SeatEvent {
  JOIN_SHOW = 'join_show',           // Client joins a show room
  LEAVE_SHOW = 'leave_show',          // Client leaves a show room
  SEAT_LOCKED = 'seat_locked',        // Server tells clients a seat is now locked
  SEAT_UNLOCKED = 'seat_unlocked',    // Server tells clients a seat is available again
  SEAT_BOOKED = 'seat_booked',        // Server tells clients a seat is permanently booked
  SEATS_UPDATED = 'seats_updated',    // Server sends full updated seat map
}

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL || '*',
    credentials: true,
  },
  namespace: '/seats', // WebSocket URL: ws://localhost:3000/seats
})
export class SeatsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(SeatsGateway.name);

  // Track how many clients are in each show room
  private showViewers: Map<string, Set<string>> = new Map();

  // ─── Client connected ───────────────────────────────────────────────────────
  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  // ─── Client disconnected ────────────────────────────────────────────────────
  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);

    // Remove client from all show rooms it was in
    this.showViewers.forEach((viewers, showId) => {
      if (viewers.has(client.id)) {
        viewers.delete(client.id);
        this.logger.log(`Client ${client.id} left show ${showId}. Viewers: ${viewers.size}`);
      }
    });
  }

  // ─── Client joins a show room ───────────────────────────────────────────────
  // Client sends: { showId: 'uuid' }
  // Client then receives real-time seat updates for that show
  @SubscribeMessage(SeatEvent.JOIN_SHOW)
  handleJoinShow(
    @MessageBody() data: { showId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const roomName = `show:${data.showId}`;
    client.join(roomName);

    if (!this.showViewers.has(data.showId)) {
      this.showViewers.set(data.showId, new Set());
    }
    this.showViewers.get(data.showId)!.add(client.id);

    this.logger.log(`Client ${client.id} joined show ${data.showId}. Viewers: ${this.showViewers.get(data.showId)!.size}`);

    // Acknowledge join
    client.emit('joined', {
      showId: data.showId,
      viewers: this.showViewers.get(data.showId)!.size,
    });
  }

  // ─── Client leaves a show room ──────────────────────────────────────────────
  @SubscribeMessage(SeatEvent.LEAVE_SHOW)
  handleLeaveShow(
    @MessageBody() data: { showId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const roomName = `show:${data.showId}`;
    client.leave(roomName);
    this.showViewers.get(data.showId)?.delete(client.id);
    this.logger.log(`Client ${client.id} left show ${data.showId}`);
  }

  // ─── Broadcast: seat locked ─────────────────────────────────────────────────
  // Called by SeatsService when a user locks seats
  // All clients watching this show see the seat turn gray
  broadcastSeatLocked(showId: string, seatIds: string[], lockedBy: string) {
    const roomName = `show:${showId}`;
    this.server.to(roomName).emit(SeatEvent.SEAT_LOCKED, {
      showId,
      seatIds,
      lockedBy,
      timestamp: new Date().toISOString(),
    });
    this.logger.log(`Broadcast: ${seatIds.length} seats locked in show ${showId}`);
  }

  // ─── Broadcast: seat unlocked ───────────────────────────────────────────────
  // Called when lock TTL expires or user cancels selection
  broadcastSeatUnlocked(showId: string, seatIds: string[]) {
    const roomName = `show:${showId}`;
    this.server.to(roomName).emit(SeatEvent.SEAT_UNLOCKED, {
      showId,
      seatIds,
      timestamp: new Date().toISOString(),
    });
    this.logger.log(`Broadcast: ${seatIds.length} seats unlocked in show ${showId}`);
  }

  // ─── Broadcast: seat permanently booked ────────────────────────────────────
  // Called after successful payment
  broadcastSeatBooked(showId: string, seatIds: string[]) {
    const roomName = `show:${showId}`;
    this.server.to(roomName).emit(SeatEvent.SEAT_BOOKED, {
      showId,
      seatIds,
      timestamp: new Date().toISOString(),
    });
    this.logger.log(`Broadcast: ${seatIds.length} seats booked in show ${showId}`);
  }

  // ─── Get viewer count for a show ────────────────────────────────────────────
  getViewerCount(showId: string): number {
    return this.showViewers.get(showId)?.size || 0;
  }
}