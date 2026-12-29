import { Process, Processor } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bull';
import { Booking, BookingStatus } from '../bookings/entities/booking.entity';
import { NotificationsService } from './notifications.service';

@Processor('reminders')
@Injectable()
export class RemindersProcessor {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly notifications: NotificationsService,
  ) {}

  @Process('send-reminder')
  async handleReminder(job: Job<{ bookingId: string }>) {
    const { bookingId } = job.data;
    this.logger.log(`Processing reminder for booking ${bookingId}`);

    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: ['slot', 'slot.master', 'slot.service', 'client'],
    });

    if (!booking) {
      this.logger.warn(`Booking ${bookingId} not found, skipping reminder`);
      return;
    }

    // Only send if still confirmed/pending
    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.PENDING
    ) {
      this.logger.log(`Booking ${bookingId} is ${booking.status}, skipping reminder`);
      return;
    }

    await this.notifications.sendReminder(booking);
    this.logger.log(`Reminder sent for booking ${bookingId}`);
  }
}
