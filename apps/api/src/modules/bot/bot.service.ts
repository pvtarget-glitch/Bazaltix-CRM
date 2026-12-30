import { BadGatewayException, ConflictException, Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { Api, Bot, InlineKeyboard, Context } from 'grammy';
import { format } from 'date-fns';
import { ru, enUS } from 'date-fns/locale';
import { Master } from '../masters/entities/master.entity';
import { Client } from '../clients/entities/client.entity';
import { ClientsService } from '../clients/clients.service';
import { SlotsService } from '../slots/slots.service';
import { BookingsService } from '../bookings/bookings.service';
import { ServicesService } from '../services/services.service';
import { Slot } from '../slots/entities/slot.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { Service } from '../services/entities/service.entity';
import { BotI18nHelper } from './helpers/bot-i18n.helper';
import { t, getDateLocale } from './i18n/bot-messages';

interface BotInstance {
  bot: Bot;
  master: Master;
  ids: CallbackIdStore;
}

/**
 * Telegram limits callback_data to 64 bytes.
 * Two UUIDs (36+36=72 chars) + prefix exceed this limit.
 * We shorten UUIDs to compact keys for callback_data.
 */
class CallbackIdStore {
  private short2full = new Map<string, string>();
  private full2short = new Map<string, string>();
  private counter = 0;

  shorten(uuid: string): string {
    const existing = this.full2short.get(uuid);
    if (existing) return existing;
    const short = (this.counter++).toString(36);
    this.short2full.set(short, uuid);
    this.full2short.set(uuid, short);
    return short;
  }

  resolve(short: string): string | undefined {
    return this.short2full.get(short);
  }
}

@Injectable()
export class BotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BotService.name);
  private bots = new Map<string, BotInstance>(); // masterId -> instance

  constructor(
    @InjectRepository(Master)
    private readonly masterRepo: Repository<Master>,
    @InjectRepository(Client)
    private readonly clientRepo: Repository<Client>,
    private readonly clientsService: ClientsService,
    private readonly slotsService: SlotsService,
    private readonly bookingsService: BookingsService,
    private readonly servicesService: ServicesService,
    private readonly i18n: BotI18nHelper,
  ) {}

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  async onModuleInit() {
    const masters = await this.masterRepo.find({
      where: { isActive: true, telegramBotToken: Not(IsNull()) },
    });

    this.logger.log(`Starting bots for ${masters.length} masters...`);
    await this.masterRepo.update({ botIsRunning: true }, { botIsRunning: false });
    await Promise.allSettled(masters.map((m) => this.startBot(m)));
  }

  async onModuleDestroy() {
    for (const { bot } of this.bots.values()) {
      await bot.stop();
    }
  }

  // ── Start / Stop individual bot ────────────────────────────────────────────
  private starting = new Map<string, Promise<void>>();

  async startBot(master: Master, token = master.telegramBotToken): Promise<void> {
    if (!token || this.starting.has(master.id) || this.bots.has(master.id)) {
      throw new ConflictException('Bot already running or starting');
    }
    const pending = this.launch(master, token);
    this.starting.set(master.id, pending);
    try {
      await pending;
    } finally {
      this.starting.delete(master.id);
    }
  }

  private async launch(master: Master, token: string) {
    try {
      const bot = new Bot(token);
      try {
        bot.botInfo = await new Api(token, { timeoutSeconds: 10 }).getMe();
      } catch {
        throw new BadGatewayException('Telegram verification failed');
      }
      const ids = new CallbackIdStore();
      this.registerHandlers(bot, master, ids);
      bot.catch(() => this.logger.error('Telegram update failed'));

      // The employee may have been deactivated during verification.
      const result = await this.masterRepo.update({ id:master.id, isActive:true }, {
        telegramBotToken: token, telegramBotUsername: bot.botInfo.username, botIsRunning: true,
      });
      if (!result.affected) throw new ConflictException('Inactive account');
      this.bots.set(master.id, { bot, master, ids });
      void bot.start({ drop_pending_updates: true }).catch(async () => {
        if (this.bots.get(master.id)?.bot !== bot) return;
        this.bots.delete(master.id);
        this.logger.error('Telegram polling failed');
        await this.masterRepo.update(master.id, { botIsRunning:false })
          .catch(() => this.logger.error('Failed to save Telegram state'));
      });
    } catch (error) {
      if (error.code === '23505') throw new ConflictException('Bot already assigned');
      throw error;
    }
  }

  async stopBot(masterId: string): Promise<void> {
    await this.starting.get(masterId)?.catch(() => undefined);
    const instance = this.bots.get(masterId);
    if (instance) {
      await instance.bot.stop();
      this.bots.delete(masterId);
      await this.masterRepo.update(masterId, { botIsRunning: false });
    }
  }

  getBotStatus(masterId: string): boolean {
    return this.bots.has(masterId);
  }

  // ── Helper: Get user language ──────────────────────────────────────────────
  private async getUserLang(organizationId: string, telegramId: string): Promise<string> {
    return await this.clientsService.getLanguage(organizationId, telegramId);
  }

  // ── Register all bot handlers ──────────────────────────────────────────────
  private registerHandlers(bot: Bot, master: Master, ids: CallbackIdStore) {

    // /start ────────────────────────────────────────────────────────────────
    bot.command('start', async (ctx) => {
      if (!ctx.from) return;

      const name = ctx.from.first_name || 'friend';
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      const services = await this.servicesService.findByMaster(master.id);
      const locale = getDateLocale(lang);
      const today = format(new Date(), 'dd.MM.yyyy', { locale });

      let servicesText = '';
      if (services.length > 0) {
        servicesText = `\n\n${t('menu.services', lang)}\n`;
        services.forEach((svc) => {
          servicesText += `• ${svc.name} — ${svc.price}₽`;

          // Add price change info
          if (svc.previousPrice && svc.priceChangedAt) {
            const changeDate = format(svc.priceChangedAt, 'dd.MM.yyyy', { locale });
            servicesText += ` <i>(${t('booking.priceChanged', lang, { oldPrice: svc.previousPrice, date: changeDate })})</i>`;
          }

          servicesText += `\n`;
        });
      }

      await ctx.reply(
        `${t('menu.welcome', lang, { name, master: master.name })}` +
        servicesText +
        `\n${t('menu.today', lang, { date: today })}\n\n` +
        `${t('menu.selectAction', lang)}`,
        {
          parse_mode: 'HTML',
          reply_markup: this.mainMenu(lang),
        },
      );
    });

    // Main menu callback ─────────────────────────────────────────────────────
    bot.callbackQuery('menu:book', async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showDatePicker(ctx, master, lang);
    });

    bot.callbackQuery('menu:my_bookings', async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showMyBookings(ctx, master, ids, lang);
    });

    bot.callbackQuery('menu:help', async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await ctx.editMessageText(
        `${t('help.title', lang)}\n\n` +
        `${t('help.bookInfo', lang)}\n` +
        `${t('help.bookingsInfo', lang)}\n\n` +
        `${t('help.footer', lang)}`,
        { parse_mode: 'HTML', reply_markup: this.backToMenuKeyboard(lang) },
      );
    });

    bot.callbackQuery('menu:back', async (ctx) => {
      await ctx.answerCallbackQuery();
      const name = ctx.from?.first_name || 'friend';
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      const services = await this.servicesService.findByMaster(master.id);
      const locale = getDateLocale(lang);
      const today = format(new Date(), 'dd.MM.yyyy', { locale });

      let servicesText = '';
      if (services.length > 0) {
        servicesText = `\n\n${t('menu.services', lang)}\n`;
        services.forEach((svc) => {
          servicesText += `• ${svc.name} — ${svc.price}₽`;

          // Add price change info
          if (svc.previousPrice && svc.priceChangedAt) {
            const changeDate = format(svc.priceChangedAt, 'dd.MM.yyyy', { locale });
            servicesText += ` <i>(${t('booking.priceChanged', lang, { oldPrice: svc.previousPrice, date: changeDate })})</i>`;
          }

          servicesText += `\n`;
        });
      }

      await ctx.editMessageText(
        `${t('menu.welcome', lang, { name, master: master.name })}` +
        servicesText +
        `\n${t('menu.today', lang, { date: today })}\n\n` +
        `${t('menu.selectAction', lang)}`,
        { parse_mode: 'HTML', reply_markup: this.mainMenu(lang) },
      );
    });

    // Language settings ──────────────────────────────────────────────────────
    bot.callbackQuery('menu:language', async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await ctx.editMessageText(
        t('language.select', lang),
        { reply_markup: this.languageKeyboard(lang) },
      );
    });

    bot.callbackQuery(/^lang:(.+)$/, async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = ctx.match[1];
      const telegramId = String(ctx.from?.id);

      // Save language preference
      if (lang !== "ru" && lang !== "en") return;
      await this.clientRepo.upsert({organizationId: master.organizationId, telegramId, firstName: ctx.from.first_name, language:lang}, ["organizationId","telegramId"]);

      await ctx.editMessageText(
        t('language.changed', lang),
        { reply_markup: this.backToMenuKeyboard(lang) }
      );
    });

    // Date selection ─────────────────────────────────────────────────────────
    bot.callbackQuery(/^date:(.+)$/, async (ctx) => {
      await ctx.answerCallbackQuery();
      const dateStr = ctx.match[1];
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showTimeSlots(ctx, master, dateStr, ids, lang);
    });

    bot.callbackQuery('date:prev', async (ctx) => {
      await ctx.answerCallbackQuery();
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showDatePicker(ctx, master, lang);
    });

    // Time slot selection ────────────────────────────────────────────────────
    bot.callbackQuery(/^slot:(.+)$/, async (ctx) => {
      await ctx.answerCallbackQuery();
      const slotId = ids.resolve(ctx.match[1]) || ctx.match[1];
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showServicePicker(ctx, master, slotId, ids, lang);
    });

    // Service selection
    bot.callbackQuery(/^svc:([^:]+):([^:]+)$/, async (ctx) => {
      await ctx.answerCallbackQuery();
      const slotId = ids.resolve(ctx.match[1]) || ctx.match[1];
      const serviceId = ids.resolve(ctx.match[2]) || ctx.match[2];
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await this.showConfirmation(ctx, master, slotId, serviceId, ids, lang);
    });

    // Confirmation ───────────────────────────────────────────────────────────
    bot.callbackQuery(/^confirm:([^:]+):([^:]+)$/, async (ctx) => {
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));
      await ctx.answerCallbackQuery(t('booking.creating', lang));
      const slotId = ids.resolve(ctx.match[1]) || ctx.match[1];
      const serviceId = ids.resolve(ctx.match[2]) || ctx.match[2];

      try {
        const booking = await this.bookingsService.create(master.id, {
          slotId,
          serviceId,
          clientTelegramId: String(ctx.from.id),
          clientFirstName: ctx.from.first_name,
          clientLastName: ctx.from.last_name,
          clientUsername: ctx.from.username,
        });
        await this.showBookingSuccess(ctx, booking, lang);
      } catch (e) {
        await ctx.editMessageText(
          t('booking.error', lang, { error: e.message }),
          { reply_markup: this.backToMenuKeyboard(lang) },
        );
      }
    });

    // Cancel booking ─────────────────────────────────────────────────────────
    bot.callbackQuery(/^cb:(.+)$/, async (ctx) => {
      await ctx.answerCallbackQuery();
      const bookingId = ids.resolve(ctx.match[1]) || ctx.match[1];
      const lang = await this.getUserLang(master.organizationId, String(ctx.from.id));

      try {
        await this.bookingsService.cancelByClient(master.id, bookingId, String(ctx.from.id));
        await ctx.editMessageText(
          t('myBookings.cancelSuccess', lang),
          { reply_markup: this.backToMenuKeyboard(lang) },
        );
      } catch (e) {
        await ctx.editMessageText(t('myBookings.cancelError', lang, { error: e.message }));
      }
    });
  }

  // ── Screens ────────────────────────────────────────────────────────────────

  private async showDatePicker(ctx: Context, master: Master, lang: string) {
    const dates = await this.slotsService.getAvailableDates(master.id);

    if (!dates.length) {
      await ctx.editMessageText(
        t('booking.noDates', lang),
        { reply_markup: this.backToMenuKeyboard(lang) },
      );
      return;
    }

    const locale = getDateLocale(lang);
    const keyboard = new InlineKeyboard();
    let count = 0;

    for (const dateStr of dates.slice(0, 21)) { // show up to 21 dates
      const date = new Date(dateStr);
      const label = format(date, 'EEE, d MMM', { locale });
      keyboard.text(label, `date:${dateStr}`);
      count++;
      if (count % 3 === 0) keyboard.row();
    }

    keyboard.row().text(t('menu.back', lang), 'menu:back');

    await ctx.editMessageText(
      `${t('booking.selectDate', lang)}\n<i>${t('booking.availableDates', lang)}</i>`,
      { parse_mode: 'HTML', reply_markup: keyboard },
    );
  }

  private async showTimeSlots(ctx: Context, master: Master, dateStr: string, ids: CallbackIdStore, lang: string) {
    const slots = await this.slotsService.getFreeSlotsForDate(master.id, dateStr);
    const date = new Date(dateStr);
    const locale = getDateLocale(lang);
    const dateLabel = format(date, 'dd MMMM (EEEE)', { locale });

    if (!slots.length) {
      await ctx.editMessageText(
        t('booking.noSlots', lang, { date: dateLabel }),
        { reply_markup: this.backToMenuKeyboard(lang) },
      );
      return;
    }

    const keyboard = new InlineKeyboard();
    slots.forEach((slot, i) => {
      const time = format(slot.startsAt, 'HH:mm');
      keyboard.text(`🕐 ${time}`, `slot:${ids.shorten(slot.id)}`);
      if ((i + 1) % 2 === 0) keyboard.row();
    });

    keyboard.row().text(t('button.otherDate', lang), 'menu:book');

    await ctx.editMessageText(
      `📅 <b>${dateLabel}</b>\n\n${t('booking.selectTime', lang)}`,
      { parse_mode: 'HTML', reply_markup: keyboard },
    );
  }

  private async showServicePicker(ctx: Context, master: Master, slotId: string, ids: CallbackIdStore, lang: string) {
    const services = await this.servicesService.findByMaster(master.id);
    const shortSlot = ids.shorten(slotId);

    if (!services.length) {
      await ctx.editMessageText(
        t('booking.noServices', lang),
        { reply_markup: this.backToMenuKeyboard(lang) },
      );
      return;
    }

    const keyboard = new InlineKeyboard();
    services.forEach((svc) => {
      const label = `${svc.name} — ${svc.price}₽`;
      keyboard.text(label, `svc:${shortSlot}:${ids.shorten(svc.id)}`).row();
    });
    keyboard.text(t('button.back', lang), 'menu:book');

    await ctx.editMessageText(
      t('booking.selectService', lang),
      { parse_mode: 'HTML', reply_markup: keyboard },
    );
  }

  private async showConfirmation(
    ctx: Context, master: Master, slotId: string, serviceId: string, ids: CallbackIdStore, lang: string,
  ) {
    const slot = await this.slotsService.findById(slotId);
    const locale = getDateLocale(lang);
    const date = format(slot.startsAt, 'dd MMMM yyyy', { locale });
    const time = format(slot.startsAt, 'HH:mm');

    const services = await this.servicesService.findByMaster(master.id);
    const svc = services.find(s => s.id === serviceId);

    if (!svc) {
      await ctx.editMessageText(
        t('booking.serviceNotFound', lang),
        { reply_markup: this.backToMenuKeyboard(lang) },
      );
      return;
    }

    let serviceInfo = `${t('booking.service', lang, { name: svc.name, price: svc.price })}\n`;

    // Add price change notification
    if (svc.previousPrice && svc.priceChangedAt) {
      const changeDate = format(svc.priceChangedAt, 'dd.MM.yyyy', { locale });
      serviceInfo += `<i>${t('booking.priceChangeNote', lang, { date: changeDate, oldPrice: svc.previousPrice })}</i>\n`;
    }

    const keyboard = new InlineKeyboard()
      .text(t('button.confirm', lang), `confirm:${ids.shorten(slotId)}:${ids.shorten(serviceId)}`)
      .row()
      .text(t('button.changeTime', lang), 'menu:book');

    await ctx.editMessageText(
      `${t('booking.confirmTitle', lang)}\n\n` +
      `${t('booking.master', lang, { name: master.name })}\n` +
      `${t('booking.date', lang, { date })}\n` +
      `${t('booking.time', lang, { time })}\n` +
      serviceInfo +
      `\n${t('booking.confirmQuestion', lang)}`,
      { parse_mode: 'HTML', reply_markup: keyboard },
    );
  }

  private async showBookingSuccess(ctx: Context, booking: Booking, lang: string) {
    const locale = getDateLocale(lang);
    const date = format(booking.slot.startsAt, 'dd MMMM yyyy', { locale });
    const time = format(booking.slot.startsAt, 'HH:mm');

    await ctx.editMessageText(
      `${t('booking.success', lang)}\n\n` +
      `${t('booking.successDetails', lang, { date, time })}`,
      {
        parse_mode: 'HTML',
        reply_markup: new InlineKeyboard()
          .text(t('menu.myBookings', lang), 'menu:my_bookings')
          .row()
          .text(t('menu.back', lang), 'menu:back'),
      },
    );
  }

  private async showMyBookings(ctx: Context, master: Master, ids: CallbackIdStore, lang: string) {
    if (!ctx.from) {
      return;
    }
    const bookings = await this.bookingsService.findByClient(
      String(ctx.from.id), master.id,
    );

    if (!bookings.length) {
      await ctx.editMessageText(
        t('myBookings.empty', lang),
        { reply_markup: this.backToMenuKeyboard(lang) },
      );
      return;
    }

    const locale = getDateLocale(lang);
    const keyboard = new InlineKeyboard();
    let text = `<b>${t('myBookings.title', lang)}</b>\n\n`;

    bookings.forEach((b, i) => {
      const date = format(b.slot.startsAt, 'dd MMM', { locale });
      const time = format(b.slot.startsAt, 'HH:mm');
      const statusEmoji = t(`myBookings.status.${b.status}`, lang);
      text += t('myBookings.item', lang, { status: statusEmoji, date, time });
      if (b.slot.service) text += t('myBookings.withService', lang, { service: b.slot.service.name });
      text += `\n`;
      keyboard.text(t('myBookings.cancelButton', lang, { date, time }), `cb:${ids.shorten(b.id)}`).row();
    });

    keyboard.text(t('menu.back', lang), 'menu:back');

    await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: keyboard });
  }

  // ── Keyboards ──────────────────────────────────────────────────────────────
  private mainMenu(lang: string) {
    return new InlineKeyboard()
      .text(t('menu.book', lang), 'menu:book')
      .row()
      .text(t('menu.myBookings', lang), 'menu:my_bookings')
      .text(t('menu.help', lang), 'menu:help')
      .row()
      .text(t('menu.language', lang), 'menu:language');
  }

  private languageKeyboard(lang: string) {
    return new InlineKeyboard()
      .text('🇷🇺 Русский', 'lang:ru')
      .text('🇬🇧 English', 'lang:en')
      .row()
      .text(lang === 'ru' ? '↩️ Назад' : '↩️ Back', 'menu:back');
  }

  private backToMenuKeyboard(lang: string) {
    return new InlineKeyboard().text(t('menu.back', lang), 'menu:back');
  }
}
