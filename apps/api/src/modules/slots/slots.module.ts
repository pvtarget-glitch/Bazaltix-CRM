import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SlotsController } from './slots.controller';
import { SlotsService } from './slots.service';
import { Slot } from './entities/slot.entity';
import { ScheduleTemplate } from '../schedule/entities/schedule-template.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Slot, ScheduleTemplate])],
  controllers: [SlotsController],
  providers: [SlotsService],
  exports: [SlotsService],
})
export class SlotsModule {}
