import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SeatType {
  RECLINER = 'RECLINER',
  PREMIUM = 'PREMIUM',
  STANDARD = 'STANDARD',
}

export enum SeatStatus {
  AVAILABLE = 'AVAILABLE',
  BOOKED = 'BOOKED',
  BLOCKED = 'BLOCKED',
}

@Entity('seats')
export class Seat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  showId: string;

  @Column({ length: 2 })
  row: string; // A, B, C ...

  @Column()
  col: number; // 1, 2, 3 ...

  @Column({ type: 'enum', enum: SeatType, default: SeatType.STANDARD })
  type: SeatType;

  @Column({ type: 'enum', enum: SeatStatus, default: SeatStatus.AVAILABLE })
  status: SeatStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: number;

  @Column({ default: false })
  isAisle: boolean; // true = gap, not a real seat

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}