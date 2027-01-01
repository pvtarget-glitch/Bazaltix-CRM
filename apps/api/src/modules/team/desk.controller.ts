import { BadRequestException, Controller, DefaultValuePipe, ForbiddenException, Get, Header,
  NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Query, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { WorkOrder } from './entities';

export function deskEnabled(me:Master) {
  return me.role==='owner' && !!me.organizationId && me.organizationId===process.env.CRM_DESK_ORG &&
    /^[a-f0-9]{64}$/.test(process.env.CRM_DESK_KEY || '');
}

@Controller('desk')
@UseGuards(JwtAuthGuard)
export class DeskController {
  constructor(private db:DataSource) {}

  private async call(path:string,body?:object) {
    try {
      const url=process.env.CRM_DESK_URL || 'http://desk:8110';
      if (!/^(https:\/\/[a-zA-Z0-9.-]+(:\d+)?|http:\/\/(desk|127\.0\.0\.1|localhost):\d+)$/.test(url)) throw Error();
      const response=await fetch(url+'/api/v1/crm/'+path,{
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error',
        signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+process.env.CRM_DESK_KEY,
          'Content-Type':'application/json'},
      });
      if (response.status===404) throw new NotFoundException();
      if (!response.ok) throw Error();
      return await response.json();
    } catch (e) {
      if(e instanceof NotFoundException) throw e;
      throw new ServiceUnavailableException('DESK_UNAVAILABLE');
    }
  }

  @Get(':kind/:id')
  @Header('Cache-Control','no-store')
  async list(@CurrentMaster() me:Master,@Param('kind') kind:string,@Param('id',ParseUUIDPipe) id:string,
      @Query('group',new DefaultValuePipe(0),ParseIntPipe) group:number,
      @Query('offset',new DefaultValuePipe(0),ParseIntPipe) offset:number) {
    if(!deskEnabled(me)) throw new ForbiddenException();
    if(!['clients','orders'].includes(kind)||group<0||group>1000000||offset<0||offset>2147483647)
      throw new BadRequestException();
    const rows=await this.db.manager.find(WorkOrder,{
      where:{organizationId:me.organizationId,...(kind==='orders'?{id}:{clientId:id})},
      select:['id','title'],order:{createdAt:'DESC',id:'DESC'},skip:group*100,take:101,
    });
    if(!rows.length) return {items:[],more:false,nextGroup:false};
    const orders=new Map(rows.slice(0,100).map(row=>[row.id,row.title]));
    const data=await this.call('tickets',{orders:[...orders.keys()],offset});
    const items=data.items.filter(row=>orders.has(row.orderId)).map(row=>({
      id:row.id,subject:row.subject,status:row.status,updated:row.updated,
      orderId:row.orderId,title:orders.get(row.orderId),
    }));
    return {items,more:!!data.more,nextGroup:rows.length>100};
  }

  @Get('orders/:id/tickets/:ticket')
  @Header('Cache-Control','no-store')
  async messages(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,
      @Param('ticket',ParseIntPipe) ticket:number,
      @Query('before',new DefaultValuePipe(0),ParseIntPipe) before:number) {
    if(!deskEnabled(me)) throw new ForbiddenException();
    if(!Number.isSafeInteger(ticket)||ticket<1||!Number.isSafeInteger(before)||before<0)
      throw new BadRequestException();
    if(!await this.db.manager.existsBy(WorkOrder,{id,organizationId:me.organizationId}))
      throw new NotFoundException();
    const data=await this.call('orders/'+id+'/tickets/'+ticket+'?before='+before);
    return {more:!!data.more,items:data.items.filter(m=>['client','reply'].includes(m.kind))
      .map(({id,kind,author,created,body,attachment})=>({id,kind,author,created,body,attachment:!!attachment}))};
  }
}
