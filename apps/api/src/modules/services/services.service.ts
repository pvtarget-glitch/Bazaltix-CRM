import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Service } from './entities/service.entity';
import { CreateServiceDto } from './dto/create-service.dto';

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
  ) {}

  findByMaster(masterId: string): Promise<Service[]> {
    return this.serviceRepo.find({
      where: { masterId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async create(masterId: string, dto: CreateServiceDto): Promise<Service> {
    const svc = this.serviceRepo.create({ ...dto, masterId });
    return this.serviceRepo.save(svc);
  }

  async update(masterId: string, id: string, dto: Partial<CreateServiceDto>): Promise<Service> {
    const svc = await this.serviceRepo.findOneBy({ id, masterId });
    if (!svc) throw new NotFoundException('Service not found');

    // Track price changes
    if (dto.price !== undefined && dto.price !== svc.price) {
      svc.previousPrice = svc.price;
      svc.priceChangedAt = new Date();
    }

    Object.assign(svc, dto);
    return this.serviceRepo.save(svc);
  }

  async remove(masterId: string, id: string): Promise<void> {
    await this.serviceRepo.update({ id, masterId }, { isActive: false });
  }
}
