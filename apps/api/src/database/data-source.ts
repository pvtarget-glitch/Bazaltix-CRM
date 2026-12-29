import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import { Organization, WorkOrder } from '../modules/team/entities';
import { Master } from '../modules/masters/entities/master.entity';
import { Service } from '../modules/services/entities/service.entity';
import { ScheduleTemplate } from '../modules/schedule/entities/schedule-template.entity';
import { Slot } from '../modules/slots/entities/slot.entity';
import { Booking } from '../modules/bookings/entities/booking.entity';
import { Client } from '../modules/clients/entities/client.entity';

config(); // загружает .env

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [Organization, WorkOrder, Master, Service, ScheduleTemplate, Slot, Booking, Client],
  migrations: ['src/database/migrations/*.ts'],
  synchronize: false,
});
