import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { ServicesService } from './services.service';
import { CreateServiceDto } from './dto/create-service.dto';

import { PartialType } from '@nestjs/swagger';
class UpdateServiceDto extends PartialType(CreateServiceDto) {}

@ApiTags('Services')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  findAll(@CurrentMaster() master: Master) {
    return this.servicesService.findByMaster(master.id);
  }

  @Post()
  create(@CurrentMaster() master: Master, @Body() dto: CreateServiceDto) {
    return this.servicesService.create(master.id, dto);
  }

  @Patch(':id')
  update(@CurrentMaster() master: Master, @Param('id') id: string, @Body() dto: UpdateServiceDto) {
    return this.servicesService.update(master.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentMaster() master: Master, @Param('id') id: string) {
    return this.servicesService.remove(master.id, id);
  }
}
