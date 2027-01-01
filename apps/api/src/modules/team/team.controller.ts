import { deskEnabled } from './desk.controller';
import { docsEnabled } from './docs.controller';
import { EventsGateway } from '../notifications/events.gateway';
import { checkTime, lockCalendar, Planning, windowFor } from "./calendar";
import { Query, Body, Controller, Get, Post, Param, Patch, UseGuards, ForbiddenException,
  NotFoundException, ConflictException, ParseUUIDPipe, BadRequestException } from '@nestjs/common';
import { IsByteLength, IsInt, Min, ValidateIf, IsIn, IsString, MinLength, MaxLength, IsEmail, IsUUID, IsOptional, Matches } from 'class-validator';
import { EntityManager, DataSource } from 'typeorm';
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
  @IsString() @MinLength(8) @IsByteLength(8,72) password: string;
}
class OrderDto extends Planning {
  @IsString() @Matches(/\S/) @MaxLength(150) title: string;
  @IsUUID() assigneeId: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
}
class EditOrder extends Planning {
  @ValidateIf((_,v)=>v!==undefined) @IsInt() @Min(1) revision?: number;
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() assigneeId?: string;
  @ValidateIf((_,v)=>v!==undefined) @IsString() @Matches(/\S/) @MaxLength(150) title?: string;
  @ValidateIf((_,v)=>v!==undefined) @IsString() @MaxLength(4000) description?: string;
  @ValidateIf((_,v)=>v!==undefined)
  @IsIn([...stages]) stage?: Stage;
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
      const assignee = await lockCalendar(tx,dto.assigneeId,organizationId);
      const time = windowFor(dto);
      if (time.startsAt) await checkTime(tx,assignee.id,time.startsAt,time.endsAt);
      if (!dto.clientId && !dto.name?.trim()) throw new BadRequestException('Client required');
      const client = dto.clientId
        ? await tx.findOneBy(Client, {id:dto.clientId, organizationId})
        : await tx.save(Client, {organizationId,firstName:dto.name!.trim(),phone:dto.phone?.trim()});
      if (!client) throw new NotFoundException('Client unavailable');
      const order = await tx.save(WorkOrder, {...time,organizationId, title:dto.title.trim(),
        assigneeId:assignee.id, clientId:client.id});
      await this.record(tx, order.id, me.name, {created:true, assignee:assignee.name, startsAt:time.startsAt, stage:'new'});
      return order;
    });
  }

  private record(tx: EntityManager, id: string, actor: string, changes: Record<string,unknown>) {
    return tx.query('INSERT INTO order_events ("orderId",actor,changes) VALUES ($1,$2,$3)',
      [id, actor, JSON.stringify(changes)]);
  }

  @Get('calendar')
  async calendar(@CurrentMaster() me:Master, @Query('from') from:string, @Query('to') to:string) {
    const start = new Date(from), end = new Date(to);
    if (!(+end > +start) || +end - +start > 32*86400000) throw new BadRequestException();
    const members = await this.db.manager.find(Master,{where:{organizationId:me.organizationId},
      select:['id','name','isActive'],order:{name:'ASC'}});
    const events = await this.db.query(`
      SELECT w.id,w.title,w.stage::text AS stage,w."assigneeId",w."startsAt",w."endsAt",b.status::text AS booking,
        concat_ws(' ',c."firstName",c."lastName") AS customer
      FROM work_orders w JOIN clients c ON c.id=w."clientId" AND c."organizationId"=w."organizationId"
      LEFT JOIN bookings b ON b.id=w."bookingId"
      WHERE w."organizationId"=$1 AND w.stage!='cancelled' AND w."startsAt"<$3 AND w."endsAt">$2
      UNION ALL SELECT s.id,'','blocked',s."masterId",s."startsAt",s."endsAt",NULL,NULL
      FROM slots s JOIN masters m ON m.id=s."masterId" WHERE m."organizationId"=$1
      AND s.status='blocked' AND s."startsAt"<$3 AND s."endsAt">$2 ORDER BY "startsAt"
    `,[me.organizationId,start,end]);
    return {members,events};
  }

  @Get('orders/:id')
  async detail(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id:string) {
    const order = await this.db.manager.findOne(WorkOrder, {
      where:{id, organizationId:me.organizationId}, relations:{client:true}
    });
    if (!order) throw new NotFoundException();
    const history = await this.db.query(
      'SELECT id, actor, changes, "createdAt" FROM order_events WHERE "orderId"=$1 ORDER BY id DESC', [id]);
    const members = await this.db.manager.find(Master, {where:{organizationId:me.organizationId},
      select:["id","name","isActive"], order:{name:"ASC"}});
    return {...order, history, members, docsEnabled:docsEnabled(me), deskEnabled:deskEnabled(me)};
  }

  @Patch('orders/:id')
  async change(@CurrentMaster() me: Master, @Param('id', ParseUUIDPipe) id:string, @Body() dto:EditOrder) {
    if (dto.assigneeId !== undefined && me.role !== 'owner') throw new ForbiddenException();
    const organizationId = me.organizationId;
    return this.db.transaction(async tx => {
      const order = await tx.findOne(WorkOrder, {where:{id, organizationId},lock:{mode:'pessimistic_write'}});
      if (!order || (me.role !== 'owner' && order.assigneeId !== me.id)) throw new NotFoundException();
      if (dto.revision !== undefined && order.revision !== dto.revision) throw new ConflictException();
      const changes: Record<string,string> = {};
      const transfer = dto.assigneeId && dto.assigneeId !== order.assigneeId;
      if (order.bookingId && (transfer || dto.startsAt!==undefined || dto.stage==='cancelled')) {
        throw new ConflictException('MANAGE_BOOKING');
      }
      if (dto.durationMinutes!==undefined && dto.startsAt===undefined) throw new BadRequestException();
      if (dto.startsAt!==undefined) {
        const time = windowFor(dto);
        if (time.startsAt?.getTime()!==order.startsAt?.getTime() || time.endsAt?.getTime()!==order.endsAt?.getTime()) {
          Object.assign(order,time);
          changes.startsAt = time.startsAt?.toISOString() ?? '';
          changes.endsAt = time.endsAt?.toISOString() ?? '';
        }
      }
      const reopen = order.stage==='cancelled' && dto.stage && dto.stage!=='cancelled';
      if (dto.stage && dto.stage !== order.stage) changes.stage = order.stage = dto.stage;
      if (transfer || reopen || changes.startsAt!==undefined) {
        const member = await lockCalendar(tx,dto.assigneeId ?? order.assigneeId,organizationId);
        if (transfer) {
          order.assigneeId = member.id;
          changes.assignee = member.name;
        }
        if (order.startsAt && order.endsAt && order.stage!=='cancelled') {
          await checkTime(tx,member.id,order.startsAt,order.endsAt,order.id);
        }
      }
      if (dto.title && dto.title.trim() !== order.title) changes.title = order.title = dto.title.trim();
      if (dto.description !== undefined && dto.description.trim() !== order.description) {
        order.description = dto.description.trim();
        changes.description = 'edited';
      }
      if (Object.keys(changes).length) {
        order.revision++;
        await tx.save(order);
        await this.record(tx,id,me.name,changes);
      }
      return order;
    });
  }
}
