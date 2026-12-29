import { EventsGateway } from '../notifications/events.gateway';
import { Body, Controller, Get, Post, Param, Patch, UseGuards, ForbiddenException,
  NotFoundException, ConflictException, ParseUUIDPipe, BadRequestException } from '@nestjs/common';
import { IsIn, IsString, MinLength, MaxLength, IsEmail, IsUUID, IsOptional, Matches } from 'class-validator';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { BotService } from '../bot/bot.service';
import { Master } from '../masters/entities/master.entity';
import { Client } from '../clients/entities/client.entity';
import { Organization, WorkOrder, Stage, stages } from './entities';

class StaffDto {
  @IsString() @Matches(/\S/) @MinLength(2) @MaxLength(50) name: string;
  @IsEmail() email: string;
  @IsString() @MinLength(8) @MaxLength(72) password: string;
}
class OrderDto {
  @IsString() @Matches(/\S/) @MaxLength(150) title: string;
  @IsUUID() assigneeId: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
}
class StageDto {
  @IsIn([...stages]) stage: Stage;
}

@Controller('team')
@UseGuards(JwtAuthGuard)
export class TeamController {
  constructor(private db: DataSource, private bots: BotService, private events: EventsGateway) {}

  @Get()
  async list(@CurrentMaster() me: Master) {
    const where = {organizationId: me.organizationId};
    const organization = await this.db.manager.findOneByOrFail(Organization, {id: me.organizationId});
    const members = await this.db.manager.find(Master, {
      where, select:['id','name','role','isActive'], order:{createdAt:'ASC'}
    });
    const orders = await this.db.manager.find(WorkOrder, {where, order:{createdAt:'DESC'}});
    return {organization, members, orders};
  }

  @Post('members')
  async add(@CurrentMaster() me: Master, @Body() dto: StaffDto) {
    if (me.role !== 'owner') throw new ForbiddenException();
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const member = await this.db.manager.save(Master, {
        name:dto.name.trim(), email:dto.email.toLowerCase(), passwordHash,
        organizationId:me.organizationId, role:'staff'
      });
      return {id:member.id};
    } catch (e) {
      if (e.code === '23505') throw new ConflictException('Email already registered');
      throw e;
    }
  }

  @Patch('members/:id/disable')
  async disable(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id: string) {
    if (me.role !== 'owner') throw new ForbiddenException();
    const result = await this.db.manager.update(Master, {id, organizationId:me.organizationId, role:'staff'},
      {isActive:false, botIsRunning:false});
    if (!result.affected) throw new NotFoundException();
    this.events.disconnectMaster(id);
    await this.bots.stopBot(id);
    return {id};
  }

  @Post('orders')
  async create(@CurrentMaster() me: Master, @Body() dto: OrderDto) {
    const {organizationId} = me;
    return this.db.manager.transaction(async tx => {
      const assignee = await tx.findOne(Master, {where:{id:dto.assigneeId, organizationId, isActive:true},
        lock:{mode:'pessimistic_read'}});
      if (!assignee) throw new NotFoundException('Assignee unavailable');
      if (!dto.clientId && !dto.name?.trim()) throw new BadRequestException('Client required');
      const client = dto.clientId
        ? await tx.findOneBy(Client, {id:dto.clientId, organizationId})
        : await tx.save(Client, {organizationId,firstName:dto.name!.trim(),phone:dto.phone?.trim()});
      if (!client) throw new NotFoundException('Client unavailable');
      return tx.save(WorkOrder, {organizationId, title:dto.title.trim(),
        assigneeId:assignee.id, clientId:client.id});
    });
  }

  @Patch('orders/:id')
  async change(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id:string, @Body() dto:StageDto) {
    const result = await this.db.manager.update(WorkOrder, {id, organizationId:me.organizationId,
      ...(me.role === 'owner' ? {} : {assigneeId:me.id})}, {stage:dto.stage});
    if (!result.affected) throw new NotFoundException();
    return {id, stage:dto.stage};
  }
}
