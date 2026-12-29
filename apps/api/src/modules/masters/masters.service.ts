// masters.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Master } from './entities/master.entity';

@Injectable()
export class MastersService {
  constructor(
    @InjectRepository(Master)
    private readonly masterRepo: Repository<Master>,
  ) {}

  async findById(id: string): Promise<Master> {
    const master = await this.masterRepo.findOneBy({ id });
    if (!master) throw new NotFoundException('Master not found');
    return master;
  }

  async update(id: string, data: Partial<Master>): Promise<Master> {
    await this.masterRepo.update(id, data);
    return this.findById(id);
  }

  async getStats(masterId: string) {
    // Simple stats query
    const result = await this.masterRepo
      .createQueryBuilder('master')
      .leftJoin('master.slots', 'slot')
      .leftJoin('slot.booking', 'booking')
      .where('master.id = :masterId', { masterId })
      .select([
        'COUNT(CASE WHEN booking.status = \'pending\' THEN 1 END) as pendingCount',
        'COUNT(CASE WHEN booking.status = \'confirmed\' THEN 1 END) as confirmedCount',
        'COUNT(CASE WHEN slot.status = \'free\' THEN 1 END) as freeSlots',
      ])
      .getRawOne();

    return result;
  }
}
