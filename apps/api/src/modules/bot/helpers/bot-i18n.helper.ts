import { Context } from 'grammy'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { Injectable } from '@nestjs/common'
import { Client } from '../../clients/entities/client.entity'
import { t } from '../i18n/bot-messages'

@Injectable()
export class BotI18nHelper {
  constructor(
    @InjectRepository(Client)
    private readonly clientRepo: Repository<Client>,
  ) {}

  /**
   * Get user's language preference from database
   */
  async getUserLanguage(telegramId: string): Promise<string> {
    const client = await this.clientRepo.findOne({
      where: { telegramId },
      select: ['language'],
    })
    return client?.language || 'ru'
  }

  /**
   * Update user's language preference
   */
  async setUserLanguage(telegramId: string, language: string): Promise<void> {
    await this.clientRepo.update({ telegramId }, { language })
  }

  /**
   * Translate a message key with parameters
   */
  translate(key: string, lang: string, params?: Record<string, string | number>): string {
    return t(key, lang, params)
  }

  /**
   * Get translation for context (automatically fetches user's language)
   */
  async translateForUser(
    telegramId: string,
    key: string,
    params?: Record<string, string | number>,
  ): Promise<string> {
    const lang = await this.getUserLanguage(telegramId)
    return t(key, lang, params)
  }
}
