import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { Organization, WorkOrder } from '../modules/team/entities';
import { Master } from '../modules/masters/entities/master.entity';
import { Service } from '../modules/services/entities/service.entity';
import { ScheduleTemplate } from '../modules/schedule/entities/schedule-template.entity';
import { Slot } from '../modules/slots/entities/slot.entity';
import { Booking } from '../modules/bookings/entities/booking.entity';
import { Client } from '../modules/clients/entities/client.entity';

export const databaseConfig = (
  config: ConfigService,
): TypeOrmModuleOptions => ({
  type: 'postgres',
  url: config.get('DATABASE_URL'),
  entities: [Organization, WorkOrder, Master, Service, ScheduleTemplate, Slot, Booking, Client],
  synchronize: false,
  logging: false, // Queries can include integration credentials.
  migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
  migrationsRun: true,
});
