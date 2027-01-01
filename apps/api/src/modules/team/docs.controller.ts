import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  NotFoundException, Param, ParseUUIDPipe, Post, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { IsInt, IsObject, IsUUID, Matches, Min } from 'class-validator';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { Organization, WorkOrder } from './entities';

class Issue {
  @IsInt() @Min(1) template: number;
  @IsInt() @Min(1) rev: number;
  @IsUUID() request: string;
  @Matches(/^[a-f0-9]{64}$/) snapshot: string;
  @IsObject() values: Record<string,string>;
}

export function docsEnabled(me:Master) {
  return me.role==='owner' && docsConfigured(me.organizationId);
}

export function docsConfigured(org:string) {
  return !!org && org===process.env.CRM_DOCS_ORG &&
    /^[a-f0-9]{64}$/.test(process.env.CRM_DOCS_KEY || '');
}

export async function callDocs(order:Pick<WorkOrder,'id'|'organizationId'>, suffix='', body?:object) {
    try {
      const url=process.env.CRM_DOCS_URL || 'http://docs:8100';
      if (!/^(https:\/\/[a-zA-Z0-9.-]+(:\d+)?|http:\/\/(docs|127\.0\.0\.1|localhost):\d+)$/.test(url)) throw Error();
      const response=await fetch(url+'/api/v1/crm/'+order.organizationId+'/'+order.id+suffix,{
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error',
        signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+process.env.CRM_DOCS_KEY,
          'Content-Type':'application/json'},
      });
      if (response.status===409) throw new ConflictException();
      if (response.status===422) throw new BadRequestException();
      if (!response.ok) throw Error();
      return suffix?Buffer.from(await response.arrayBuffer()):await response.json();
    } catch (e) {
      if (e instanceof ConflictException || e instanceof BadRequestException) throw e;
      throw new ServiceUnavailableException('DOCS_UNAVAILABLE');
    }
  }

@Controller('team/orders/:id/documents')
@UseGuards(JwtAuthGuard)
export class DocsController {
  constructor(private db:DataSource) {}

  private async order(me:Master,id:string) {
    if (!docsEnabled(me)) throw new ForbiddenException();
    const order=await this.db.manager.findOne(WorkOrder,{
      where:{id,organizationId:me.organizationId},relations:{client:true},
    });
    if (!order || order.client.organizationId!==me.organizationId) throw new NotFoundException();
    return order;
  }

  private async defaults(order:WorkOrder) {
    const org=await this.db.manager.findOneByOrFail(Organization,{id:order.organizationId});
    const [price]=await this.db.query(
      "SELECT amount FROM finance_entries WHERE \"orderId\"=$1 AND kind='price' ORDER BY revision DESC LIMIT 1",[order.id]);
    const client=order.client;
    const values={
      'company.name':org.name,'client.name':[client.firstName,client.lastName].filter(Boolean).join(' '),
      'client.phone':client.phone||'','order.number':order.id,'order.stage':order.stage,
      'order.title':order.title,'order.description':order.description,'order.total':price?(price.amount/100).toFixed(2):'',
    };
    return {values,snapshot:createHash('sha256').update(JSON.stringify([order.revision,values])).digest('hex')};
  }

  @Get()
  async list(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string) {
    const order=await this.order(me,id);
    const {templates,items}=await callDocs(order);
    return {templates,items,...await this.defaults(order)};
  }

  @Post()
  async issue(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,@Body() dto:Issue) {
    const order=await this.order(me,id);
    const defaults=await this.defaults(order);
    if (dto.snapshot!==defaults.snapshot) throw new ConflictException();
    const {template,rev,request,values}=dto;
    if (Object.keys(values).length>40 || Object.values(values).some(v=>typeof v!=='string'||v.length>4000))
      throw new BadRequestException();
    return callDocs(order,'',{template,rev,request,values});
  }

  @Get(':document/:format')
  async download(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,
      @Param('document') doc:string,@Param('format') fmt:string,@Res() res:Response) {
    if (!/^[1-9]\d{0,14}$/.test(doc) || !['pdf','docx'].includes(fmt)) throw new BadRequestException();
    const file=await callDocs(await this.order(me,id),'/'+doc+'/'+fmt);
    res.set({'Content-Disposition':'attachment; filename="document-'+doc+'.'+fmt+'"','Cache-Control':'no-store',
      'Content-Type':fmt==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
    res.send(file);
  }
}
