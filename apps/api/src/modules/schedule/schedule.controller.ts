import { Controller, Get, Put, Post, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { ScheduleTemplatesService } from './schedule.service';
import { UpsertTemplateDto } from './dto/upsert-template.dto';

@ApiTags('Schedule')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('schedule')
export class ScheduleTemplatesController {
  constructor(private readonly scheduleService: ScheduleTemplatesService) {}

  @Get('templates')
  getTemplates(@CurrentMaster() master: Master) {
    return this.scheduleService.findByMaster(master.id);
  }

  @Put('templates')
  upsertTemplates(@CurrentMaster() master: Master, @Body() dto: UpsertTemplateDto) {
    return this.scheduleService.upsert(master.id, dto);
  }

  @Post('apply')
  apply(@CurrentMaster() master: Master, @Query('days') days?: number) {
    return this.scheduleService.applyAndGenerate(master.id, days);
  }
}
