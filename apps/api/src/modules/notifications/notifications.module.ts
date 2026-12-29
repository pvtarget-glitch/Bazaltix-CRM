import { InboxController, InboxScheduler } from './inbox';
import { AuthModule } from '../auth/auth.module';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationsService } from './notifications.service';
import { RemindersProcessor } from './reminders.processor';
import { EventsGateway } from './events.gateway';
import { Booking } from '../bookings/entities/booking.entity';

@Module({
  imports: [AuthModule,
    BullModule.registerQueue({ name: 'reminders' }),
    TypeOrmModule.forFeature([Booking]),
  ],
  controllers: [InboxController],
  providers: [InboxScheduler, NotificationsService, RemindersProcessor, EventsGateway],
  exports: [NotificationsService, EventsGateway],
})
export class NotificationsModule {}
