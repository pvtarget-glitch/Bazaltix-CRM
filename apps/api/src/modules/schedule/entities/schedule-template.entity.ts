import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, CreateDateColumn, UpdateDateColumn,
} from 'typeorm';
import { Master } from '../../masters/entities/master.entity';

@Entity('schedule_templates')
export class ScheduleTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // 0 = Monday, 6 = Sunday
  @Column('int')
  dayOfWeek: number;

  // "09:00"
  @Column()
  startTime: string;

  // "18:00"
  @Column()
  endTime: string;

  // Duration of each slot in minutes
  @Column('int', { default: 60 })
  slotDurationMinutes: number;

  @Column({ default: true })
  isActive: boolean;

  @ManyToOne(() => Master, (m) => m.scheduleTemplates, { onDelete: 'CASCADE' })
  master: Master;

  @Column()
  masterId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
