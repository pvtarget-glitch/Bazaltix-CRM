import { Injectable, Logger } from '@nestjs/common';
import { Bot, InlineKeyboard } from 'grammy';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Booking } from '../bookings/entities/booking.entity';
import { Master } from '../masters/entities/master.entity';
import { EventsGateway } from './events.gateway';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly eventsGateway: EventsGateway) {}

  // ── Notify master: new booking received ────────────────────────────────────
  async notifyMasterNewBooking(master: Master, booking: Booking): Promise<void> {
    // 1. Push via WebSocket to dashboard
    this.eventsGateway.emitToMaster(master.id, 'new_booking', {
      bookingId: booking.id,
      clientName: `${booking.client.firstName} ${booking.client.lastName || ''}`.trim(),
      clientUsername: booking.client.username,
      slotDate: format(booking.slot.startsAt, 'dd MMMM yyyy', { locale: ru }),
      slotTime: format(booking.slot.startsAt, 'HH:mm'),
      service: booking.slot.service?.name,
    });

    // 2. Send Telegram message to master's personal chat
    if (master.telegramChatId && master.telegramBotToken) {
      await this.sendToChat(master.telegramBotToken, master.telegramChatId,
        `🔔 <b>Новая запись!</b>\n\n` +
        `👤 Клиент: ${booking.client.firstName}` +
        (booking.client.username ? ` (@${booking.client.username})` : '') +
        `\n📅 ${format(booking.slot.startsAt, 'dd MMMM', { locale: ru })}` +
        ` в ${format(booking.slot.startsAt, 'HH:mm')}\n` +
        (booking.slot.service ? `✨ Услуга: ${booking.slot.service.name}\n` : '') +
        (booking.clientNote ? `💬 Комментарий: ${booking.clientNote}\n` : '') +
        `\n<i>Подтвердите запись в панели управления.</i>`
      );
    }
  }

  // ── Notify client: booking confirmed ──────────────────────────────────────
  async notifyClientConfirmed(booking: Booking): Promise<void> {
    const { slot } = booking;
    const date = format(slot.startsAt, 'dd MMMM yyyy', { locale: ru });
    const time = format(slot.startsAt, 'HH:mm');

    if (!slot.master.telegramBotToken) return;

    await this.sendToChat(
      slot.master.telegramBotToken,
      booking.client.telegramId,
      `✅ <b>Запись подтверждена!</b>\n\n` +
      `📅 Дата: <b>${date}</b>\n` +
      `🕐 Время: <b>${time}</b>\n` +
      (slot.service ? `✨ Услуга: ${slot.service.name}\n` : '') +
      `\nЖдём вас! Если планы изменятся — отмените запись заранее.`,
      this.clientKeyboard(),
    );
  }

  // ── Notify client: booking cancelled ──────────────────────────────────────
  async notifyClientCancelled(booking: Booking, reason?: string, byClient = false): Promise<void> {
    const { slot } = booking;
    const date = format(slot.startsAt, 'dd MMMM', { locale: ru });
    const time = format(slot.startsAt, 'HH:mm');

    if (!slot.master.telegramBotToken) return;

    const cancelledBy = byClient ? 'вами' : 'мастером';

    await this.sendToChat(
      slot.master.telegramBotToken,
      booking.client.telegramId,
      `❌ <b>Запись отменена</b>\n\n` +
      `Запись на ${date} в ${time} была отменена ${cancelledBy}.\n` +
      (reason ? `Причина: ${reason}\n` : '') +
      `\nВы можете записаться на другое время.`,
      this.clientKeyboard(),
    );
  }

  // ── Remind client 24h before ───────────────────────────────────────────────
  async sendReminder(booking: Booking): Promise<void> {
    const { slot } = booking;
    const date = format(slot.startsAt, 'dd MMMM', { locale: ru });
    const time = format(slot.startsAt, 'HH:mm');

    if (!slot.master.telegramBotToken) return;

    await this.sendToChat(
      slot.master.telegramBotToken,
      booking.client.telegramId,
      `⏰ <b>Напоминание о записи</b>\n\n` +
      `Завтра у вас запись:\n` +
      `📅 ${date} в <b>${time}</b>\n` +
      (slot.service ? `✨ ${slot.service.name}\n` : '') +
      `\nДо встречи! 👋`,
      this.clientKeyboard(),
    );
  }

  // ── Internal helpers ───────────────────────────────────────────────────────
  private clientKeyboard(): InlineKeyboard {
    return new InlineKeyboard()
      .text('📅 Записаться', 'menu:book')
      .text('📋 Мои записи', 'menu:my_bookings')
      .row()
      .text('🏠 Главное меню', 'menu:back');
  }

  private async sendToChat(token: string, chatId: string, text: string, keyboard?: InlineKeyboard): Promise<void> {
    if (!token || !chatId) return;
    try {
      const bot = new Bot(token);
      await bot.api.sendMessage(chatId, text, {
        parse_mode: 'HTML',
        ...(keyboard ? { reply_markup: keyboard } : {}),
      });
    } catch (e) {
      this.logger.warn("Telegram delivery failed");
    }
  }
}
