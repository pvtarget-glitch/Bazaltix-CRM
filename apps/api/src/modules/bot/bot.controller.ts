import {
  Controller, Post, Get, Body, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { BotService } from './bot.service';
import { IsString, Matches, MaxLength } from 'class-validator';

class ConnectBotDto {
  @IsString()
  @MaxLength(150)
  @Matches(/^[0-9]+:[A-Za-z0-9_-]+$/)
  token: string;
}

@ApiTags('Bot')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bot')
export class BotController {
  constructor(
    private readonly botService: BotService,
    @InjectRepository(Master)
    private readonly masterRepo: Repository<Master>,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Get bot status for current master' })
  getStatus(@CurrentMaster() master: Master) {
    return {
      isRunning: this.botService.getBotStatus(master.id),
      configured: Boolean(master.telegramBotToken),
      username: master.telegramBotToken ? master.telegramBotUsername : null,
    };
  }

  @Post('connect')
  @ApiOperation({ summary: 'Connect a Telegram bot token' })
  async connect(@CurrentMaster() master: Master, @Body() dto: ConnectBotDto) {
    await this.botService.startBot(master, dto.token);
    return { success: true, message: 'Bot connected and started' };
  }

  @Post('disconnect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop the bot' })
  async disconnect(@CurrentMaster() master: Master) {
    await this.botService.stopBot(master.id);
    await this.masterRepo.update(master.id, { telegramBotToken: null, telegramBotUsername: null, botIsRunning: false });
    return { success: true, message: 'Bot disconnected' };
  }
}
