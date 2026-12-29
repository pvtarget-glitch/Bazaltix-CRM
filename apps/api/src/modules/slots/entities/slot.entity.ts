import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, OneToOne, CreateDateColumn,
} from 'typeorm';
import { Master } from '../../masters/entities/master.entity';
import { Service } from '../../services/entities/service.entity';
import { Booking } from '../../bookings/entities/booking.entity';

export enum SlotStatus {
  FREE = 'free',
  BOOKED = 'booked',
  BLOCKED = 'blocked',
}

@Entity('slots')
export class Slot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('timestamptz')
  startsAt: Date;

  @Column('timestamptz')
  endsAt: Date;

  @Column({
    type: 'enum',
    enum: SlotStatus,
    default: SlotStatus.FREE,
  })
  status: SlotStatus;

  // Optional: pre-assign a service to the slot
  @ManyToOne(() => Service, { nullable: true, onDelete: 'SET NULL' })
  service: Service | null;

  @Column({ nullable: true })
  serviceId: string | null;

  @ManyToOne(() => Master, (m) => m.slots, { onDelete: 'CASCADE' })
  master: Master;

  @Column()
  masterId: string;

  @OneToOne(() => Booking, (b) => b.slot, { nullable: true })
  booking: Booking | null;

  // Optional note (e.g. "First consultation")
  @Column({ type: 'varchar', nullable: true })
  note: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
