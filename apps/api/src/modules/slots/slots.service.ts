import { availableSlot, lockCalendar, checkTime } from '../team/calendar';
import { Service } from '../services/entities/service.entity';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, Not } from 'typeorm';
import {
  startOfDay, endOfDay, startOfMonth, endOfMonth,
  addMinutes, setHours, setMinutes, parseISO,
  isAfter, format, addDays,
} from 'date-fns';
import { Slot, SlotStatus } from './entities/slot.entity';
import { ScheduleTemplate } from '../schedule/entities/schedule-template.entity';
import { CreateSlotDto } from './dto/create-slot.dto';
import { CreateBulkSlotsDto } from './dto/create-bulk-slots.dto';
import { BlockRangeDto } from './dto/block-range.dto';
import { SlotsQueryDto } from './dto/slots-query.dto';

@Injectable()
export class SlotsService {
  constructor(
    @InjectRepository(Slot)
    private readonly slotRepo: Repository<Slot>,
    @InjectRepository(ScheduleTemplate)
    private readonly templateRepo: Repository<ScheduleTemplate>,
  ) {}

  // ── Get slots for a date range ──────────────────────────────────────────────
  async findByRange(masterId: string, query: SlotsQueryDto): Promise<Slot[]> {
    const from = query.from ? parseISO(query.from) : startOfMonth(new Date());
    const to = query.to ? parseISO(query.to) : endOfMonth(new Date());

    const qb = this.slotRepo.createQueryBuilder('slot')
      .leftJoinAndSelect('slot.service','service')
      .leftJoinAndSelect('slot.booking','booking')
      .leftJoinAndSelect('booking.client','client')
      .where('slot.masterId=:masterId',{masterId})
      .andWhere('slot.startsAt BETWEEN :start AND :end',{start:startOfDay(from),end:endOfDay(to)})
      .andWhere(`(slot.status!='free' OR (${availableSlot}))`);
    if (query.status) qb.andWhere('slot.status=:status',{status:query.status});
    return qb.orderBy('slot.startsAt','ASC').getMany();
  }

  // ── Get free slots for a specific date (public - for bot) ──────────────────
  async getFreeSlotsForDate(masterId: string, dateStr: string): Promise<Slot[]> {
    const date = parseISO(dateStr);
    return this.free(masterId,new Date(Math.max(+startOfDay(date),Date.now())),endOfDay(date))
      .leftJoinAndSelect('slot.service','service').getMany();
  }

  private free(masterId:string,from:Date,to:Date) {
    return this.slotRepo.createQueryBuilder('slot')
      .where('slot.masterId=:masterId AND slot.status=:status',{masterId,status:SlotStatus.FREE})
      .andWhere('slot.startsAt BETWEEN :from AND :to',{from,to})
      .andWhere(availableSlot).orderBy('slot.startsAt','ASC');
  }

  async getAvailableDates(masterId: string): Promise<string[]> {
    const from = new Date();
    const slots = await this.free(masterId,from,addDays(from,60)).select(['slot.startsAt']).getMany();

    // Unique dates
    const unique = new Set(slots.map(s => format(s.startsAt, 'yyyy-MM-dd')));
    return Array.from(unique);
  }

  // ── Create single slot ─────────────────────────────────────────────────────
  async createOne(masterId: string, dto: CreateSlotDto): Promise<Slot> {
    if (dto.serviceId && !await this.slotRepo.manager.existsBy(Service,{id:dto.serviceId,masterId,isActive:true})) {
      throw new BadRequestException('Invalid service');
    }
    const startsAt = parseISO(dto.startsAt);
    const endsAt = addMinutes(startsAt, dto.durationMinutes || 60);

    // Check for overlap
    await this.checkOverlap(masterId, startsAt, endsAt);

    const slot = this.slotRepo.create({
      master: { id: masterId } as any,
      startsAt,
      endsAt,
      serviceId: dto.serviceId || null,
      note: dto.note || null,
      status: SlotStatus.FREE,
    });

    return this.slotRepo.save(slot);
  }

  // ── Create multiple slots ──────────────────────────────────────────────────
  async createBulk(masterId: string, dto: CreateBulkSlotsDto): Promise<Slot[]> {
    if (dto.serviceId && !await this.slotRepo.manager.existsBy(Service,{id:dto.serviceId,masterId,isActive:true})) {
      throw new BadRequestException('Invalid service');
    }
    const slots: Slot[] = [];

    for (const startStr of dto.startTimes) {
      const startsAt = parseISO(startStr);
      const endsAt = addMinutes(startsAt, dto.durationMinutes || 60);

      try {
        await this.checkOverlap(masterId, startsAt, endsAt);
        slots.push(this.slotRepo.create({
          master: { id: masterId } as any,
          startsAt,
          endsAt,
          serviceId: dto.serviceId || null,
          status: SlotStatus.FREE,
        }));
      } catch {
        // Skip overlapping slots silently
      }
    }

    return this.slotRepo.save(slots);
  }

  // ── Apply week template: generate slots for N days ─────────────────────────
  async applyTemplate(masterId: string, daysAhead = 30): Promise<{ created: number }> {
    if (!Number.isInteger(+daysAhead) || +daysAhead < 1 || +daysAhead > 365) throw new BadRequestException();
    const templates = await this.templateRepo.find({
      where: { masterId, isActive: true },
    });

    if (!templates.length) {
      throw new BadRequestException('No active schedule templates found');
    }

    const slots: Slot[] = [];
    const today = startOfDay(new Date());

    for (let i = 0; i < daysAhead; i++) {
      const day = addDays(today, i);
      // dayOfWeek: 0=Mon, 6=Sun (JS getDay: 0=Sun, 1=Mon...)
      const dow = day.getDay() === 0 ? 6 : day.getDay() - 1;

      const template = templates.find(t => t.dayOfWeek === dow);
      if (!template) continue;

      // Load existing slots for this day to avoid duplicates
      const existingSlots = await this.slotRepo.find({
        where: { masterId, startsAt: Between(startOfDay(day), endOfDay(day)) },
        select: ['startsAt'],
      });
      const existingTimes = new Set(existingSlots.map(s => s.startsAt.getTime()));

      const [startH, startM] = template.startTime.split(':').map(Number);
      const [endH, endM] = template.endTime.split(':').map(Number);

      let current = setMinutes(setHours(day, startH), startM);
      const endTime = setMinutes(setHours(day, endH), endM);

      while (addMinutes(current, template.slotDurationMinutes) <= endTime) {
        const slotStart = new Date(current);
        const slotEnd = addMinutes(current, template.slotDurationMinutes);

        if (!existingTimes.has(slotStart.getTime())) {
          slots.push(this.slotRepo.create({
            master: { id: masterId } as any,
            startsAt: slotStart,
            endsAt: slotEnd,
            status: SlotStatus.FREE,
          }));
        }

        current = slotEnd;
      }
    }

    await this.slotRepo.save(slots);
    return { created: slots.length };
  }

  // ── Block a date range ─────────────────────────────────────────────────────
  async blockRange(masterId: string, dto: BlockRangeDto): Promise<{ blocked: number }> {
    return this.slotRepo.manager.transaction(async tx=>{
      await lockCalendar(tx,masterId);
      const result = await tx.query(`UPDATE slots slot SET status='blocked'
        WHERE slot."masterId"=$1 AND slot.status='free' AND slot."startsAt" BETWEEN $2 AND $3
        AND ${availableSlot} RETURNING slot.id`,[masterId,parseISO(dto.from),parseISO(dto.to)]);
      return {blocked:result[1]};
    });
  }

  async updateStatus(masterId:string,slotId:string,status:SlotStatus):Promise<Slot> {
    if (![SlotStatus.BLOCKED,SlotStatus.FREE].includes(status)) throw new BadRequestException();
    return this.slotRepo.manager.transaction(async tx=>{
      await lockCalendar(tx,masterId);
      const slot=await tx.findOne(Slot,{where:{id:slotId,masterId},lock:{mode:'pessimistic_write'}});
      if (!slot) throw new NotFoundException();
      if (slot.status===SlotStatus.BOOKED) throw new BadRequestException('Slot is booked');
      if (slot.status===status) return slot;
      if (status===SlotStatus.BLOCKED) await checkTime(tx,masterId,slot.startsAt,slot.endsAt);
      slot.status=status;
      return tx.save(slot);
    });
  }

  // ── Delete slot ────────────────────────────────────────────────────────────
  async remove(masterId: string, slotId: string): Promise<void> {
    const slot = await this.slotRepo.findOne({
      where: { id: slotId, masterId, status: Not(SlotStatus.BOOKED) },
    });
    if (!slot) throw new NotFoundException('Slot not found or already booked');
    const result = await this.slotRepo.delete({id:slotId, masterId, status:Not(SlotStatus.BOOKED)});
    if (!result.affected) throw new BadRequestException('Slot is booked');
  }

  // ── Find by ID ─────────────────────────────────────────────────────────────
  async findById(slotId: string): Promise<Slot> {
    const slot = await this.slotRepo.findOne({
      where: { id: slotId },
      relations: ['master', 'service', 'booking'],
    });
    if (!slot) throw new NotFoundException('Slot not found');
    return slot;
  }

  // ── Private helpers ────────────────────────────────────────────────────────
  private async checkOverlap(masterId: string, startsAt: Date, endsAt: Date) {
    const overlap = await this.slotRepo
      .createQueryBuilder('slot')
      .where('slot.masterId = :masterId', { masterId })
      .andWhere('slot.status != :blocked', { blocked: SlotStatus.BLOCKED })
      .andWhere('slot.startsAt < :end AND slot.endsAt > :start', {
        start: startsAt,
        end: endsAt,
      })
      .getOne();

    if (overlap) {
      throw new BadRequestException(
        `Slot overlaps with existing slot at ${format(overlap.startsAt, 'HH:mm')}`,
      );
    }
  }
}
