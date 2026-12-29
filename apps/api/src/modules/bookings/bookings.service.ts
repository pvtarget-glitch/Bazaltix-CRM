import { Master } from '../masters/entities/master.entity';
import { Service } from '../services/entities/service.entity';
import {
  Injectable, NotFoundException, BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Repository } from 'typeorm';
import { Queue } from 'bull';
import { subHours, differenceInMilliseconds } from 'date-fns';
import { Booking, BookingStatus } from './entities/booking.entity';
import { Slot, SlotStatus } from '../slots/entities/slot.entity';
import { Client } from '../clients/entities/client.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingsQueryDto } from './dto/bookings-query.dto';

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Slot)
    private readonly slotRepo: Repository<Slot>,
    @InjectRepository(Client)
    private readonly clientRepo: Repository<Client>,
    @InjectQueue('reminders')
    private readonly remindersQueue: Queue,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Create booking (called from Telegram bot) ──────────────────────────────
  async create(masterId: string, dto: CreateBookingDto): Promise<Booking> {
    const id = await this.bookingRepo.manager.transaction(async tx => {
      const slot = await tx.findOne(Slot, {
        where: { id: dto.slotId, masterId }, lock: { mode: 'pessimistic_write' },
      });
      if (!slot || slot.status !== SlotStatus.FREE || slot.startsAt <= new Date()) {
        throw new ConflictException('Slot no longer available');
      }
      const master = await tx.findOneByOrFail(Master, { id: masterId, isActive: true });
      const serviceId = dto.serviceId || slot.serviceId;
      if (serviceId && !await tx.existsBy(Service, { id: serviceId, masterId, isActive:true })) {
        throw new BadRequestException('Invalid service');
      }
      const key = { organizationId: master.organizationId, telegramId: dto.clientTelegramId };
      await tx.upsert(Client, { ...key, firstName:dto.clientFirstName,
        lastName:dto.clientLastName, username:dto.clientUsername }, ['organizationId','telegramId']);
      const client = await tx.findOneByOrFail(Client, key);
      await tx.update(Slot, slot.id, {status:SlotStatus.BOOKED, serviceId});
      const booking = await tx.save(Booking, {slotId:slot.id, clientId:client.id,
        clientNote:dto.note, status:BookingStatus.PENDING});
      return booking.id;
    });
    const saved = await this.findById(id);
    await this.scheduleReminder(saved);
    await this.notifications.notifyMasterNewBooking(saved.slot.master, saved);
    return saved;
  }

  async findAll(masterId: string, query: BookingsQueryDto): Promise<Booking[]> {
    const qb = this.bookingRepo
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.slot', 'slot')
      .leftJoinAndSelect('slot.service', 'service')
      .leftJoinAndSelect('booking.client', 'client')
      .where('slot.masterId = :masterId', { masterId })
      .orderBy('slot.startsAt', 'ASC');

    if (query.status) {
      qb.andWhere('booking.status = :status', { status: query.status });
    }

    if (query.from) {
      qb.andWhere('slot.startsAt >= :from', { from: new Date(query.from) });
    }

    if (query.to) {
      qb.andWhere('slot.startsAt <= :to', { to: new Date(query.to) });
    }

    return qb.getMany();
  }

  // ── Get client bookings (for bot: "my bookings") ───────────────────────────
  async findByClient(telegramId: string, masterId: string): Promise<Booking[]> {
    return this.bookingRepo
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.slot', 'slot')
      .leftJoinAndSelect('slot.service', 'service')
      .leftJoinAndSelect('booking.client', 'client')
      .where('client.telegramId = :telegramId', { telegramId })
      .andWhere('slot.masterId = :masterId', { masterId })
      .andWhere('booking.status IN (:...statuses)', {
        statuses: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
      })
      .orderBy('slot.startsAt', 'ASC')
      .getMany();
  }

  // ── Confirm booking ────────────────────────────────────────────────────────
  async confirm(masterId: string, bookingId: string): Promise<Booking> {
    const booking = await this.findByMaster(masterId, bookingId);
    if (booking.status !== BookingStatus.PENDING) {
      throw new BadRequestException('Only pending bookings can be confirmed');
    }
    booking.status = BookingStatus.CONFIRMED;
    const updated = await this.bookingRepo.update({id:booking.id, status:BookingStatus.PENDING},
      {status:BookingStatus.CONFIRMED});
    if (!updated.affected) throw new ConflictException();

    await this.notifications.notifyClientConfirmed(booking);
    return booking;
  }

  // ── Cancel by master ───────────────────────────────────────────────────────
  async cancelByMaster(masterId: string, bookingId: string, reason?: string): Promise<Booking> {
    const booking = await this.findByMaster(masterId, bookingId);
    return this.cancelBooking(booking, BookingStatus.CANCELLED_BY_MASTER, reason);
  }

  // ── Cancel by client (via bot) ─────────────────────────────────────────────
  async cancelByClient(masterId: string, bookingId: string, telegramId: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: ['slot', 'slot.master', 'client'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.slot.masterId !== masterId || booking.client.telegramId !== telegramId) {
      throw new BadRequestException('Not your booking');
    }
    return this.cancelBooking(booking, BookingStatus.CANCELLED_BY_CLIENT);
  }

  // ── Find by ID ─────────────────────────────────────────────────────────────
  async findById(id: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id },
      relations: ['slot', 'slot.master', 'slot.service', 'client'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  // ── Private helpers ────────────────────────────────────────────────────────
  async findByMaster(masterId: string, bookingId: string): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: ['slot', 'slot.master', 'slot.service', 'client'],
    });
    if (!booking || booking.slot.masterId !== masterId) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  private async cancelBooking(
    booking: Booking,
    status: BookingStatus,
    reason?: string,
  ): Promise<Booking> {
    await this.bookingRepo.manager.transaction(async tx => {
      await tx.findOneOrFail(Slot, {where:{id: booking.slotId}, lock:{mode:'pessimistic_write'}});
      const removed = await tx.delete(Booking, { id:booking.id, slotId:booking.slotId });
      if (!removed.affected) throw new ConflictException('Booking already cancelled');
      await tx.update(Slot, booking.slotId, {status:SlotStatus.FREE, serviceId:null});
    });
    if (booking.reminderJobId) {
      const job = await this.remindersQueue.getJob(booking.reminderJobId);
      if (job) await job.remove();
    }
    await this.notifications.notifyClientCancelled(booking, reason, status === BookingStatus.CANCELLED_BY_CLIENT);
    return booking;
  }

  private async scheduleReminder(booking: Booking): Promise<void> {
    const fireAt = subHours(booking.slot.startsAt, 24);
    const delay = differenceInMilliseconds(fireAt, new Date());

    if (delay > 0) {
      const job = await this.remindersQueue.add(
        'send-reminder',
        { bookingId: booking.id },
        { delay, jobId: `reminder-${booking.id}` },
      );
      booking.reminderJobId = String(job.id);
      await this.bookingRepo.update(booking.id, {reminderJobId: booking.reminderJobId});
    }
  }
}
