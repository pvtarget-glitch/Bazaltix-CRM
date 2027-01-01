import { deskEnabled } from '../team/desk.controller';
import { IsString, Matches, MaxLength } from "class-validator";
import { ParseUUIDPipe, Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ClientsService } from './clients.service';

import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
class NotesDto {
  @IsString() @MaxLength(4000) notes: string;
}
class ContactDto extends NotesDto {
  @IsString() @Matches(/\S/) @MaxLength(80) firstName: string;
  @IsString() @MaxLength(80) lastName: string;
  @IsString() @MaxLength(32) phone: string;
}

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
  async findOne(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id: string) {
    return {...await this.clientsService.findById(me.organizationId, id), deskEnabled:deskEnabled(me)};
  }

  @Patch(':id')
  edit(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContactDto) {
    return this.clientsService.update(me.organizationId, id, {
      firstName:dto.firstName.trim(), lastName:dto.lastName.trim(),
      phone:dto.phone.trim(), notes:dto.notes.trim()
    });
  }

  @Patch(':id/notes')
  updateNotes(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id: string, @Body() notes: NotesDto) {
    return this.clientsService.update(me.organizationId, id, {notes:notes.notes});
  }
}
