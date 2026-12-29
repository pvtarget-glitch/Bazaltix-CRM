import { Body, Controller, Delete, ForbiddenException, Get, Header, Headers, HttpCode,
  Post, UnauthorizedException, UseGuards, BadRequestException } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsInt, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Master } from '../masters/entities/master.entity';
import { Client } from '../clients/entities/client.entity';
import { WorkOrder } from './entities';

const cmsId=/^[a-f0-9]{16}$/;
class Setup {
  @IsUUID() assignee:string;
}
class Batch {
  @IsArray() @ArrayMaxSize(1000) @Matches(cmsId,{each:true}) ids:string[];
}
class Lead {
  @Matches(cmsId) id:string;
  @IsInt() @Min(1) created:number;
  @IsInt() @Min(1) expires:number;
  @IsString() @MaxLength(100) name:string;
  @Matches(/^\+?[0-9 ()-]{10,30}$/) @MaxLength(30) phone:string;
  @IsString() @MaxLength(500) message:string;
  @IsString() @MaxLength(300) form:string;
  @IsString() @MaxLength(1500) path:string;
}

function owner(me:Master){
  if(me.role!=='owner')throw new ForbiddenException();
}
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');

@Controller('cms')
export class CmsController {
  constructor(private db:DataSource){}

  @Get()
  @UseGuards(JwtAuthGuard)
  async status(@CurrentMaster() me:Master){
    owner(me);
    const [link]=await this.db.query('SELECT assignee,since,"lastCheck" FROM cms_links WHERE org=$1',[me.organizationId]);
    const members=await this.db.manager.find(Master,{where:{organizationId:me.organizationId,isActive:true},
      select:['id','name'],order:{name:'ASC'}});
    const [stats]=await this.db.query(`SELECT count(*)::int AS imported FROM work_orders
      WHERE "organizationId"=$1 AND "cmsRequestId" IS NOT NULL`,[me.organizationId]);
    return {link:link??null,members,imported:stats.imported};
  }

  @Post('connect')
  @Header('Cache-Control','no-store')
  @UseGuards(JwtAuthGuard)
  async connect(@CurrentMaster() me:Master,@Body() dto:Setup){
    owner(me);
    const token='bzc_'+randomBytes(32).toString('hex');
    const links=await this.db.query(`INSERT INTO cms_links (org,assignee,digest)
      SELECT "organizationId",id,$3 FROM masters WHERE "organizationId"=$1 AND id=$2 AND "isActive"
      ON CONFLICT(org) DO UPDATE SET digest=excluded.digest,assignee=excluded.assignee,"lastCheck"=NULL
      RETURNING org`,[me.organizationId,dto.assignee,digest(token)]);
    if(!links.length)throw new BadRequestException();
    return {token};
  }

  @Delete()
  @UseGuards(JwtAuthGuard)
  async disconnect(@CurrentMaster() me:Master){
    owner(me);
    await this.db.query('DELETE FROM cms_links WHERE org=$1',[me.organizationId]);
    return {ok:true};
  }

  // Serialise deliveries and revocation per organisation, including concurrent cron runs.
  private async link(tx:EntityManager,auth:string){
    if(!/^Bearer bzc_[a-f0-9]{64}$/.test(auth??''))throw new UnauthorizedException();
    const [row]=await tx.query('SELECT org,assignee,since FROM cms_links WHERE digest=$1 FOR UPDATE',
      [digest(auth.slice(7))]);
    if(!row)throw new UnauthorizedException();
    return row;
  }

  @Post('pending')
  @HttpCode(200)
  async pending(@Headers('authorization') auth:string,@Body() batch:Batch){
    return this.db.transaction(async tx=>{
      const {org,since}=await this.link(tx,auth);
      const seen=await tx.query(`SELECT "cmsRequestId" AS id FROM work_orders
        WHERE "organizationId"=$1 AND "cmsRequestId"=ANY($2::varchar[])`,[org,batch.ids]);
      const ids=new Set(seen.map(r=>r.id));
      await tx.query('UPDATE cms_links SET "lastCheck"=now() WHERE org=$1',[org]);
      return {since:Number(since),pending:batch.ids.filter(id=>!ids.has(id))};
    });
  }

  @Post('requests')
  @HttpCode(200)
  async accept(@Headers('authorization') auth:string,@Body() lead:Lead){
    return this.db.transaction(async tx=>{
      const {org,assignee,since}=await this.link(tx,auth);
      const now=Math.floor(Date.now()/1000);
      if(lead.created<Number(since)||lead.created>now+60||lead.expires<=now||lead.expires<=lead.created||
        !/^\d{10,15}$/.test(lead.phone.replace(/\D/g,''))||
        Object.values(lead).some(v=>typeof v==='string'&&v.includes('\0')))throw new BadRequestException();
      if(await tx.existsBy(WorkOrder,{organizationId:org,cmsRequestId:lead.id}))return {created:false};
      const active={organizationId:org,isActive:true};
      const member=await tx.findOne(Master,{where:{...active,id:assignee},lock:{mode:'for_no_key_update'}})
        ?? await tx.findOne(Master,{where:{...active,role:'owner'},lock:{mode:'for_no_key_update'}});
      if(!member)throw new BadRequestException();
      const client=await tx.save(Client,{organizationId:org,firstName:lead.name.trim()||'Bazaltix CMS',phone:lead.phone.trim()});
      const title=Array.from(lead.form.trim()||'Bazaltix CMS').slice(0,150).join('');
      const order=await tx.save(WorkOrder,{organizationId:org,assigneeId:member.id,clientId:client.id,
        cmsRequestId:lead.id,title,description:[lead.message.trim(),lead.path.trim()].filter(Boolean).join('\n\n')});
      await tx.query('INSERT INTO order_events ("orderId",actor,changes) VALUES ($1,$2,$3)',
        [order.id,'Bazaltix CMS',JSON.stringify({created:true,assignee:member.name,stage:'new'})]);
      return {created:true};
    });
  }
}
