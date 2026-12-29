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
import { IsString } from 'class-validator';

class ConnectBotDto {
  @IsString()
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
      username: master.telegramBotUsername,
    };
  }

  @Post('connect')
  @ApiOperation({ summary: 'Connect a Telegram bot token' })
  async connect(@CurrentMaster() master: Master, @Body() dto: ConnectBotDto) {
    // Save token and start bot
    await this.masterRepo.update(master.id, { telegramBotToken: dto.token });
    const updated = await this.masterRepo.findOneBy({ id: master.id });
    if (!updated) {
      throw new Error('Master not found after update');
    }
    await this.botService.startBot(updated);
    return { success: true, message: 'Bot connected and started' };
  }

  @Post('disconnect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop the bot' })
  async disconnect(@CurrentMaster() master: Master) {
    await this.botService.stopBot(master.id);
    await this.masterRepo.update(master.id, { telegramBotToken: null });
    return { success: true, message: 'Bot disconnected' };
  }
}
