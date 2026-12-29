import { Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClientsService } from './clients.service';

import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
@ApiTags('Clients')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  findAll(@CurrentMaster() me: Master) {
    return this.clientsService.findAll(me.organizationId);
  }

  @Get(':id')
  findOne(@CurrentMaster() me: Master, @Param('id') id: string) {
    return this.clientsService.findById(me.organizationId, id);
  }

  @Patch(':id/notes')
  updateNotes(@CurrentMaster() me: Master, @Param('id') id: string, @Body('notes') notes: string) {
    return this.clientsService.updateNotes(me.organizationId, id, notes);
  }
}
