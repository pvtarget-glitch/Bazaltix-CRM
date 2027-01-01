import { DeskController } from './modules/team/desk.controller';
import { DocsController } from './modules/team/docs.controller';
import { IntegrationsController } from "./modules/team/integrations.controller";
import { WebhookWorker } from "./modules/team/webhook.worker";
import { CmsController } from './modules/team/cms.controller';
import { StockController } from './modules/team/stock.controller';
import { FinanceController } from './modules/team/finance.controller';
import { TeamController } from './modules/team/team.controller';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './modules/auth/auth.module';
import { MastersModule } from './modules/masters/masters.module';
import { ServicesModule } from './modules/services/services.module';
import { ScheduleTemplatesModule } from './modules/schedule/schedule.module';
import { SlotsModule } from './modules/slots/slots.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { ClientsModule } from './modules/clients/clients.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { BotModule } from './modules/bot/bot.module';
import { HealthModule } from './modules/health/health.module';
import { databaseConfig } from './config/database.config';

@Module({
  providers: [WebhookWorker],
  controllers: [DeskController, DocsController, IntegrationsController, CmsController, TeamController, FinanceController, StockController],
  imports: [
    // Config
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),

    // Database
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: databaseConfig,
    }),

    // Redis Queue
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: config.get('REDIS_URL'),
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
        },
      }),
    }),

    // Cron jobs
    ScheduleModule.forRoot(),

    // Feature modules
    AuthModule,
    MastersModule,
    ServicesModule,
    ScheduleTemplatesModule,
    SlotsModule,
    BookingsModule,
    ClientsModule,
    NotificationsModule,
    BotModule,
    HealthModule,
  ],
})
export class AppModule {}
