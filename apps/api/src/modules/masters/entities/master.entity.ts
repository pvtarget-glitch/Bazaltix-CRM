import {
  Entity, PrimaryGeneratedColumn, Column,
  ManyToOne, OneToMany, CreateDateColumn, UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../team/entities';
import { Exclude } from 'class-transformer';
import { Service } from '../../services/entities/service.entity';
import { Slot } from '../../slots/entities/slot.entity';
import { ScheduleTemplate } from '../../schedule/entities/schedule-template.entity';

@Entity('masters')
export class Master {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Organization, { nullable: false })
  organization: Organization;

  @Column('uuid')
  organizationId: string;

  @Column({ default: 'staff' })
  role: 'owner' | 'staff';

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column()
  @Exclude()
  passwordHash: string;

  @Column({ default: 0 })
  @Exclude()
  sessionVersion: number;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  description: string;

  @Column({ nullable: true })
  avatarUrl: string;

  // Telegram bot token (from @BotFather), unique per master
  @Column({ type: 'varchar', nullable: true, unique: true })
  @Exclude()
  telegramBotToken: string | null;

  // Master's own Telegram ID for receiving notifications
  @Column({ nullable: true })
  telegramChatId: string;

  @Column({ type: 'varchar', nullable: true })
  telegramBotUsername: string | null;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  botIsRunning: boolean;

  // How many days ahead to auto-generate slots
  @Column({ default: 30 })
  scheduleHorizonDays: number;

  // Preferred language (ru or en)
  @Column({ default: 'ru' })
  language: string;

  @OneToMany(() => Service, (s) => s.master, { cascade: true })
  services: Service[];

  @OneToMany(() => Slot, (s) => s.master, { cascade: true })
  slots: Slot[];

  @OneToMany(() => ScheduleTemplate, (t) => t.master, { cascade: true })
  scheduleTemplates: ScheduleTemplate[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
