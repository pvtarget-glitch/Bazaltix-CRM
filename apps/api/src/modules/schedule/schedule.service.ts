import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ScheduleTemplate } from './entities/schedule-template.entity';
import { SlotsService } from '../slots/slots.service';
import { UpsertTemplateDto } from './dto/upsert-template.dto';

@Injectable()
export class ScheduleTemplatesService {
  constructor(
    @InjectRepository(ScheduleTemplate)
    private readonly templateRepo: Repository<ScheduleTemplate>,
    private readonly slotsService: SlotsService,
  ) {}

  findByMaster(masterId: string): Promise<ScheduleTemplate[]> {
    return this.templateRepo.find({
      where: { masterId },
      order: { dayOfWeek: 'ASC' },
    });
  }

  async upsert(masterId: string, dto: UpsertTemplateDto): Promise<ScheduleTemplate[]> {
    // Delete existing and recreate (simple strategy)
    await this.templateRepo.delete({ masterId });

    const templates = dto.templates.map(t =>
      this.templateRepo.create({ ...t, masterId })
    );

    return this.templateRepo.save(templates);
  }

  async applyAndGenerate(masterId: string, daysAhead = 30) {
    return this.slotsService.applyTemplate(masterId, daysAhead);
  }
}
