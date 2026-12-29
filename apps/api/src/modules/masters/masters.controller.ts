import { EventsGateway } from '../notifications/events.gateway';
import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from './entities/master.entity';
import { MastersService } from './masters.service';

import { IsByteLength, IsIn, IsString, IsOptional, MaxLength, MinLength, IsInt, Min, Max } from 'class-validator';

class ChangePasswordDto {
  @IsString() @MinLength(8) currentPassword: string;
  @IsString() @MinLength(8) @IsByteLength(8, 72) newPassword: string;
}

class ProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(50) name?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(30) telegramChatId?: string;
  @IsOptional() @IsIn(['ru','en']) language?: string;
  @IsOptional() @IsInt() @Min(1) @Max(365) scheduleHorizonDays?: number;
}

@ApiTags('Masters')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('masters')
export class MastersController {
  constructor(private readonly mastersService: MastersService, private readonly events: EventsGateway) {}

  @Patch('me/password')
  async changePassword(@CurrentMaster() master: Master, @Body() dto: ChangePasswordDto) {
    await this.mastersService.changePassword(master, dto.currentPassword, dto.newPassword);
    this.events.disconnectMaster(master.id);
    return { changed: true };
  }

  @Get('me')
  getMe(@CurrentMaster() master: Master) {
    return master;
  }

  @Patch('me')
  updateMe(@CurrentMaster() master: Master, @Body() data: ProfileDto) {
    return this.mastersService.update(master.id, data);
  }

  @Get('me/stats')
  getStats(@CurrentMaster() master: Master) {
    return this.mastersService.getStats(master.id);
  }
}
