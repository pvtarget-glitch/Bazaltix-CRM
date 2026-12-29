import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, CreateDateColumn, UpdateDateColumn,
} from 'typeorm';
import { Master } from '../../masters/entities/master.entity';

@Entity('services')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column('int')
  durationMinutes: number;

  @Column('decimal', { precision: 10, scale: 2 })
  price: number;

  @Column({ nullable: true })
  color: string; // Hex color for calendar display

  @Column({ default: true })
  isActive: boolean;

  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  previousPrice: number;

  @Column({ type: 'timestamp', nullable: true })
  priceChangedAt: Date;

  @ManyToOne(() => Master, (m) => m.services, { onDelete: 'CASCADE' })
  master: Master;

  @Column()
  masterId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
