import {
  Controller, Get, Patch, Param, Body, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { BookingsService } from './bookings.service';
import { BookingsQueryDto } from './dto/bookings-query.dto';

@ApiTags('Bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all bookings with filters' })
  findAll(@CurrentMaster() master: Master, @Query() query: BookingsQueryDto) {
    return this.bookingsService.findAll(master.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get booking detail' })
  findOne(@CurrentMaster() master: Master, @Param('id') id: string) {
    return this.bookingsService.findByMaster(master.id, id);
  }

  @Patch(':id/confirm')
  @ApiOperation({ summary: 'Confirm a pending booking' })
  confirm(@CurrentMaster() master: Master, @Param('id') id: string) {
    return this.bookingsService.confirm(master.id, id);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel a booking (by master)' })
  cancel(
    @CurrentMaster() master: Master,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    return this.bookingsService.cancelByMaster(master.id, id, reason);
  }
}
