import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException,
  Get, Header, Headers, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post,
  UnauthorizedException, UseGuards } from '@nestjs/common';
import { ArrayNotEmpty, ArrayUnique, Equals, IsArray, IsDefined, IsIn, IsISO8601,
  IsObject, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Master } from '../masters/entities/master.entity';
import { Client } from '../clients/entities/client.entity';
import { WorkOrder } from './entities';
import { callDocs, docsConfigured } from './docs.controller';
import { Res } from '@nestjs/common';
import type { Response } from 'express';
import { targets } from './webhook.worker';

const scopes=['orders:create','orders:status','orders:documents'];
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function owner(me:Master){
  if(me.role!=='owner')throw new ForbiddenException();
  return me.organizationId;
}

class Key {
  @Matches(/^[a-z0-9][a-z0-9._-]{0,47}$/) name:string;
  @IsArray() @ArrayNotEmpty() @ArrayUnique() @IsIn(scopes,{each:true}) scopes:string[];
}
class Target {
  @IsString() url:string;
}
class OrderData {
  @IsString() @Matches(/\S/) @MaxLength(150) title:string;
  @IsString() @Matches(/\S/) @MaxLength(100) name:string;
  @Matches(/^\+?\d{10,15}$/) phone:string;
}
class Incoming {
  @IsUUID() id:string;
  @Equals('crm.order.create.v1') type:string;
  @IsISO8601({strict:true,strictSeparator:true}) @Matches(/T\d\d:\d\d:\d\d(\.\d+)?Z$/) occurredAt:string;
  @IsDefined() @IsObject() @ValidateNested() @Type(()=>OrderData) data:OrderData;
}

@Controller('v1')
export class IntegrationsController {
  constructor(private db:DataSource){}

  @Get('integrations')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  async list(@CurrentMaster() me:Master){
    const org=owner(me);
    const keys=await this.db.query('SELECT id,name,scopes,used FROM integration_keys WHERE org=$1 ORDER BY name',[org]);
    const hooks=await this.db.query('SELECT id,url,paused FROM webhook_targets WHERE org=$1 ORDER BY url',[org]);
    const log=await this.db.query(`
      (SELECT j.id,j.kind,t.url AS source,j.created,j.result,j.attempts,j.due
       FROM webhook_jobs j JOIN webhook_targets t ON j.target=t.id WHERE t.org=$1
       ORDER BY j.created DESC LIMIT 50)
      UNION ALL
      (SELECT id,'crm.order.create.v1',source,received,'200',1,NULL FROM inbound_events
       WHERE org=$1 ORDER BY received DESC LIMIT 50)
      ORDER BY created DESC LIMIT 50`,[org]);
    return {keys,hooks,targets:targets(),log};
  }

  @Post('keys')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  async key(@CurrentMaster() me:Master,@Body() dto:Key){
    const token='bzk_'+randomBytes(32).toString('hex');
    const rows=await this.db.query(`INSERT INTO integration_keys(org,name,digest,scopes)
      VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`,[owner(me),dto.name,hash(token),dto.scopes]);
    if(!rows.length)throw new ConflictException();
    return {id:rows[0].id,token};
  }

  @Delete('keys/:id')
  @UseGuards(JwtAuthGuard)
  async revoke(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string){
    await this.db.query('DELETE FROM integration_keys WHERE org=$1 AND id=$2',[owner(me),id]);
    return {ok:true};
  }

  @Post('hooks')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  async hook(@CurrentMaster() me:Master,@Body() dto:Target){
    const org=owner(me);
    if(!targets().includes(dto.url))throw new BadRequestException();
    const secret=randomBytes(32).toString('hex');
    const rows=await this.db.query(`INSERT INTO webhook_targets(org,url,secret)
      VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,[org,dto.url,secret]);
    if(!rows.length)throw new ConflictException();
    return {id:rows[0].id,secret};
  }

  @Delete('hooks/:id')
  @UseGuards(JwtAuthGuard)
  async remove(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string){
    await this.db.query('DELETE FROM webhook_targets WHERE org=$1 AND id=$2',[owner(me),id]);
    return {ok:true};
  }

  private async lookup(tx:EntityManager,auth:string,lock=false){
    if(!/^Bearer bzk_[a-f0-9]{64}$/.test(auth||''))throw new UnauthorizedException();
    const [key]=await tx.query('SELECT * FROM integration_keys WHERE digest=$1'+(lock?' FOR UPDATE':''),[hash(auth.slice(7))]);
    if(!key)throw new UnauthorizedException();
    return key;
  }

  private async authorize(tx:EntityManager,auth:string,scope:string){
    const key=await this.lookup(tx,auth,true);
    if(!key.scopes.includes(scope))throw new ForbiddenException();
    await tx.query('UPDATE integration_keys SET used=now() WHERE id=$1',[key.id]);
    return key;
  }

  @Get('events/check')
  @Header('Cache-Control','no-store')
  async capabilities(@Headers('authorization') auth:string){
    const key=await this.lookup(this.db.manager,auth);
    return {service:'crm',scopes:scopes.filter(scope=>key.scopes.includes(scope))};
  }

  @Post('events/test')
  @HttpCode(200)
  @Header('Cache-Control','no-store')
  async testEvent(@Headers('authorization') auth:string,@Body() dto:Incoming){
    const key=await this.lookup(this.db.manager,auth);
    if(!key.scopes.includes('orders:create'))throw new ForbiddenException();
    this.validateEvent(dto);
    return {service:'crm',receipt:dto.id,stored:false};
  }

  @Get('orders/:id')
  @Header('Cache-Control','no-store')
  async status(@Headers('authorization') auth:string,@Param('id',ParseUUIDPipe) id:string){
    return this.db.transaction(async tx=>{
      const {org}=await this.authorize(tx,auth,'orders:status');
      const [row]=await tx.query('SELECT id,stage FROM work_orders WHERE "organizationId"=$1 AND id=$2',[org,id]);
      if(!row)throw new NotFoundException();
      return row;
    });
  }

  private documentOrder(auth:string,id:string) {
    return this.db.transaction(async tx=>{
      const {org}=await this.authorize(tx,auth,'orders:documents');
      if(!docsConfigured(org))throw new ForbiddenException();
      const [row]=await tx.query('SELECT id,"organizationId" FROM work_orders WHERE "organizationId"=$1 AND id=$2',[org,id]);
      if(!row)throw new NotFoundException();
      return row;
    });
  }

  @Get('orders/:id/documents')
  @Header('Cache-Control','no-store')
  async documents(@Headers('authorization') auth:string,@Param('id',ParseUUIDPipe) id:string) {
    const {items}=await callDocs(await this.documentOrder(auth,id));
    return {items:items.map(({id,number,title})=>({id,number,title}))};
  }

  @Get('orders/:id/documents/:doc/pdf')
  async pdf(@Headers('authorization') auth:string,@Param('id',ParseUUIDPipe) id:string,
      @Param('doc') doc:string,@Res() res:Response) {
    if(!/^[1-9]\d{0,14}$/.test(doc))throw new BadRequestException();
    const file=await callDocs(await this.documentOrder(auth,id),'/'+doc+'/pdf');
    res.set({'Content-Type':'application/pdf','Cache-Control':'no-store',
      'Content-Disposition':'attachment; filename="order-'+doc+'.pdf"'});
    res.send(file);
  }

  private validateEvent(dto:Incoming){
    const {name,title}=dto.data;
    if(!Number.isFinite(Date.parse(dto.occurredAt)) || (name+title).includes('\0') || Date.parse(dto.occurredAt)>Date.now()+60000)throw new BadRequestException();
  }

  @Post('events')
  @HttpCode(200)
  async accept(@Headers('authorization') auth:string,@Body() dto:Incoming){
    const {name,title,phone}=dto.data;
    this.validateEvent(dto);
    const fingerprint=hash(JSON.stringify([dto.occurredAt,name,title,phone]));
    return this.db.transaction(async tx=>{
      const {org,name:source}=await this.authorize(tx,auth,'orders:create');
      const [prior]=await tx.query('SELECT fingerprint,order_id FROM inbound_events WHERE org=$1 AND source=$2 AND id=$3',
        [org,source,dto.id]);
      if(prior){
        if(prior.fingerprint!==fingerprint)throw new ConflictException();
        return {orderId:prior.order_id};
      }
      const member=await tx.findOneByOrFail(Master,{organizationId:org,role:'owner',isActive:true});
      const client=await tx.save(Client,{organizationId:org,firstName:name.trim(),phone});
      const order=await tx.save(WorkOrder,{organizationId:org,title:title.trim(),clientId:client.id,assigneeId:member.id});
      await tx.query('INSERT INTO order_events ("orderId",actor,changes) VALUES ($1,$2,$3)',
        [order.id,'API · '+source,JSON.stringify({created:true,assignee:member.name,stage:'new'})]);
      await tx.query('INSERT INTO inbound_events(org,source,id,fingerprint,order_id) VALUES($1,$2,$3,$4,$5)',
        [org,source,dto.id,fingerprint,order.id]);
      return {orderId:order.id};
    });
  }
}
