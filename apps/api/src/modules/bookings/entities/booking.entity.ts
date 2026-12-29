import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, OneToOne, JoinColumn,
  CreateDateColumn, UpdateDateColumn,
} from 'typeorm';
import { Client } from '../../clients/entities/client.entity';
import { Slot } from '../../slots/entities/slot.entity';

export enum BookingStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  CANCELLED_BY_CLIENT = 'cancelled_by_client',
  CANCELLED_BY_MASTER = 'cancelled_by_master',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
}

@Entity('bookings')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: BookingStatus,
    default: BookingStatus.PENDING,
  })
  status: BookingStatus;

  @ManyToOne(() => Client, (c) => c.bookings, { onDelete: 'CASCADE' })
  client: Client;

  @Column()
  clientId: string;

  @OneToOne(() => Slot, (s) => s.booking, { onDelete: 'CASCADE' })
  @JoinColumn()
  slot: Slot;

  @Column()
  slotId: string;

  // Client's notes at booking time
  @Column({ nullable: true })
  clientNote: string;

  // Master's internal note
  @Column({ nullable: true })
  masterNote: string;

  // Reminder job ID in BullMQ (for cancellation if needed)
  @Column({ nullable: true })
  reminderJobId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
