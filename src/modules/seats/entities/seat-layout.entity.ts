import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('seat_layouts')
export class SeatLayout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  venueId: string;

  @Column()
  totalRows: number;

  @Column()
  totalCols: number;

  // Stores aisle column positions e.g. [7, 8]
  @Column({ type: 'jsonb', default: [] })
  aisleColumns: number[];

  // Stores blocked seat positions e.g. ["A1", "A14"]
  @Column({ type: 'jsonb', default: [] })
  blockedSeats: string[];

  // Price config per type e.g. { RECLINER: 400, PREMIUM: 250, STANDARD: 150 }
  @Column({ type: 'jsonb' })
  priceConfig: Record<string, number>;

  // Row to seat type mapping e.g. { A: 'RECLINER', B: 'RECLINER', C: 'PREMIUM' }
  @Column({ type: 'jsonb' })
  rowTypeMap: Record<string, string>;

  @CreateDateColumn()
  createdAt: Date;
}