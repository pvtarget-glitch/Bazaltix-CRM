import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BotService } from './bot.service';
import { BotController } from './bot.controller';
import { Master } from '../masters/entities/master.entity';
import { Client } from '../clients/entities/client.entity';
import { SlotsModule } from '../slots/slots.module';
import { BookingsModule } from '../bookings/bookings.module';
import { ServicesModule } from '../services/services.module';
import { ClientsModule } from '../clients/clients.module';
import { BotI18nHelper } from './helpers/bot-i18n.helper';

@Module({
  imports: [
    TypeOrmModule.forFeature([Master, Client]),
    SlotsModule,
    BookingsModule,
    ServicesModule,
    ClientsModule,
  ],
  providers: [BotService, BotI18nHelper],
  controllers: [BotController],
  exports: [BotService],
})
export class BotModule {}
