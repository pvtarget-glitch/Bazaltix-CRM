// clients.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkOrder } from '../team/entities';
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

  async findById(organizationId: string, id: string) {
    const client = await this.clientRepo.findOne({
      where: { organizationId, id },
      relations: ['bookings', 'bookings.slot', 'bookings.slot.service'],
    });
    if (!client) throw new NotFoundException('Client not found');
    const orders = await this.clientRepo.manager.find(WorkOrder, {
      where:{organizationId,clientId:id}, order:{createdAt:'DESC'},
      select:['id','title','stage','createdAt','assigneeId']
    });
    return {...client, orders};
  }

  async update(organizationId: string, id: string, fields: Partial<Pick<Client,'firstName'|'lastName'|'phone'|'notes'>>): Promise<Client> {
    await this.clientRepo.update({ id, organizationId }, fields);
    return this.findById(organizationId, id);
  }

  async getLanguage(organizationId: string, telegramId: string): Promise<string> {
    const client = await this.clientRepo.findOneBy({ organizationId, telegramId });
    return client?.language || 'ru';
  }
}
