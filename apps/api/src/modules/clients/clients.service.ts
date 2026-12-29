// clients.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Client } from './entities/client.entity';

@Injectable()
export class ClientsService {
  constructor(
    @InjectRepository(Client)
    private readonly clientRepo: Repository<Client>,
  ) {}

  findAll(organizationId: string): Promise<Client[]> {
    return this.clientRepo.find({ where: { organizationId }, relations: ['bookings'], order: { createdAt: 'DESC' } });
  }

  async findById(organizationId: string, id: string): Promise<Client> {
    const client = await this.clientRepo.findOne({
      where: { organizationId, id },
      relations: ['bookings', 'bookings.slot', 'bookings.slot.service'],
    });
    if (!client) throw new NotFoundException('Client not found');
    return client;
  }

  async updateNotes(organizationId: string, id: string, notes: string): Promise<Client> {
    await this.clientRepo.update({ id, organizationId }, { notes });
    return this.findById(organizationId, id);
  }

  async getLanguage(organizationId: string, telegramId: string): Promise<string> {
    const client = await this.clientRepo.findOneBy({ organizationId, telegramId });
    return client?.language || 'ru';
  }
}
