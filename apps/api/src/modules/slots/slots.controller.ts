import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { SlotsService } from './slots.service';
import { CreateSlotDto } from './dto/create-slot.dto';
import { CreateBulkSlotsDto } from './dto/create-bulk-slots.dto';
import { BlockRangeDto } from './dto/block-range.dto';
import { SlotsQueryDto } from './dto/slots-query.dto';
import { SlotStatus } from './entities/slot.entity';

@ApiTags('Slots')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('slots')
export class SlotsController {
  constructor(private readonly slotsService: SlotsService) {}

  @Get()
  @ApiOperation({ summary: 'Get slots for a date range' })
  findAll(@CurrentMaster() master: Master, @Query() query: SlotsQueryDto) {
    return this.slotsService.findByRange(master.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a single slot' })
  createOne(@CurrentMaster() master: Master, @Body() dto: CreateSlotDto) {
    return this.slotsService.createOne(master.id, dto);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Create multiple slots at once' })
  createBulk(@CurrentMaster() master: Master, @Body() dto: CreateBulkSlotsDto) {
    return this.slotsService.createBulk(master.id, dto);
  }

  @Post('apply-template')
  @ApiOperation({ summary: 'Generate slots from weekly template' })
  applyTemplate(
    @CurrentMaster() master: Master,
    @Query('days') days?: number,
  ) {
    return this.slotsService.applyTemplate(master.id, days || master.scheduleHorizonDays);
  }

  @Post('block')
  @ApiOperation({ summary: 'Block a date range' })
  blockRange(@CurrentMaster() master: Master, @Body() dto: BlockRangeDto) {
    return this.slotsService.blockRange(master.id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update slot status' })
  updateStatus(
    @CurrentMaster() master: Master,
    @Param('id') id: string,
    @Body('status') status: SlotStatus,
  ) {
    return this.slotsService.updateStatus(master.id, id, status);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a free slot' })
  remove(@CurrentMaster() master: Master, @Param('id') id: string) {
    return this.slotsService.remove(master.id, id);
  }
}
