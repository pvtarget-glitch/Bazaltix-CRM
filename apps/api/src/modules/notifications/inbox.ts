import {Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, UseGuards} from '@nestjs/common';
import {Interval} from '@nestjs/schedule';
import {IsBoolean, IsIn, IsInt} from 'class-validator';
import {DataSource} from 'typeorm';
import {JwtAuthGuard} from '../../common/guards/jwt-auth.guard';
import {CurrentMaster} from '../../common/decorators/current-master.decorator';
import {Master} from '../masters/entities/master.entity';

class Preferences {
  @IsInt() @IsIn([0,15,30,60,120]) minutes:number;
  @IsBoolean() overdue:boolean;
  @IsBoolean() stock:boolean;
}

@Injectable()
export class InboxScheduler {
  constructor(private db:DataSource){}
  @Interval(60000)
  async tick(){
    await this.db.transaction(async tx=>{
      await tx.query(`DELETE FROM inbox n USING work_orders w WHERE w.id=n."orderId"
        AND n.kind='soon' AND w."startsAt"<=now()`);
      // Lock matching orders during insertion so concurrent edits invalidate stale alerts.
      await tx.query(`INSERT INTO inbox(recipient,kind,"orderId")
        SELECT m.id,CASE WHEN w."startsAt">now() THEN 'soon' ELSE 'late' END,w.id
        FROM work_orders w JOIN masters m ON m.id=w."assigneeId" AND m."organizationId"=w."organizationId"
        LEFT JOIN inbox_settings p ON p.recipient=m.id
        WHERE w.stage IN ('new','active') AND m."isActive" AND w."startsAt" IS NOT NULL
          AND ((w."startsAt">now() AND w."startsAt"<=now()+coalesce(p.minutes,30)*interval '1 minute')
            OR (coalesce(p.overdue,true) AND w."endsAt"<=now() AND w."endsAt">now()-interval '24 hours'))
        FOR UPDATE OF w SKIP LOCKED ON CONFLICT DO NOTHING`);
    });
  }
}

@Controller('inbox')
@UseGuards(JwtAuthGuard)
export class InboxController {
  constructor(private db:DataSource){}

  @Get()
  async list(@CurrentMaster() me:Master){
    const params=[me.id,me.organizationId];
    return this.db.transaction('REPEATABLE READ',async tx=>{
      const [settings]=await tx.query('SELECT minutes,overdue,stock FROM inbox_settings WHERE recipient=$1',[me.id]);
      const rows=await tx.query(`SELECT n.id,n.kind,n."createdAt",n.seen,n."orderId",w.title,w."startsAt",w."endsAt",
          i.sku,i.name,i.balance,i.unit,i.minimum,
          (count(*) FILTER(WHERE NOT n.seen) OVER())::int AS unread
        FROM inbox n LEFT JOIN work_orders w ON w.id=n."orderId"
        LEFT JOIN stock_items i ON i.id=n.item
        WHERE n.recipient=$1 AND (w."organizationId"=$2 OR (i.org=$2 AND $3::boolean))
        ORDER BY n.seen,n."createdAt" DESC,n.id LIMIT 100`,[...params,me.role==='owner']);
      return {items:rows,unread:rows[0]?.unread??0,settings:settings??{minutes:30,overdue:true,stock:true}};
    });
  }

  @Patch('settings')
  async save(@CurrentMaster() me:Master,@Body() dto:Preferences){
    await this.db.transaction(async tx=>{
      await tx.query(`INSERT INTO inbox_settings(recipient,minutes,overdue,stock) VALUES ($1,$2,$3,$4)
        ON CONFLICT (recipient) DO UPDATE SET minutes=$2,overdue=$3,stock=$4`,[me.id,dto.minutes,dto.overdue,dto.stock]);
      await tx.query(`DELETE FROM inbox WHERE recipient=$1 AND
        ((kind='low' AND NOT $2) OR (kind='late' AND NOT $3) OR
        (kind='soon' AND "orderId" IN (SELECT id FROM work_orders WHERE "startsAt">now()+$4::int*interval '1 minute')))`,
        [me.id,dto.stock,dto.overdue,dto.minutes]);
      if(me.role==='owner' && dto.stock){
        await tx.query(`INSERT INTO inbox(recipient,kind,item)
          SELECT $1,'low',id FROM stock_items WHERE org=$2 AND balance<=minimum ON CONFLICT DO NOTHING`,
          [me.id,me.organizationId]);
      }
    });
    return dto;
  }

  @Patch('read')
  async readAll(@CurrentMaster() me:Master){
    await this.db.query('UPDATE inbox SET seen=true WHERE recipient=$1 AND NOT seen',[me.id]);
    return {ok:true};
  }

  @Patch(':id/read')
  async read(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string){
    const [,count]=await this.db.query('UPDATE inbox SET seen=true WHERE id=$1 AND recipient=$2',[id,me.id]);
    if(!count)throw new NotFoundException();
    return {ok:true};
  }
}
