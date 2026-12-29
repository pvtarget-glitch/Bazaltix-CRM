// schedule.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleTemplatesController } from './schedule.controller';
import { ScheduleTemplatesService } from './schedule.service';
import { ScheduleTemplate } from './entities/schedule-template.entity';
import { SlotsModule } from '../slots/slots.module';

@Module({
  imports: [TypeOrmModule.forFeature([ScheduleTemplate]), SlotsModule],
  controllers: [ScheduleTemplatesController],
  providers: [ScheduleTemplatesService],
  exports: [ScheduleTemplatesService],
})
export class ScheduleTemplatesModule {}
