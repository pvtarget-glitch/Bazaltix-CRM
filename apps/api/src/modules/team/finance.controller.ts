import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards
} from '@nestjs/common';
import { IsDateString, IsIn, IsInt, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { DataSource, EntityManager } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { WorkOrder } from './entities';

const kinds = ['price','payment','refund','expense','recovery'] as const;
const dayPattern = /^[1-9]\d{3}-\d{2}-\d{2}$/;

class Period {
  @Matches(dayPattern) @IsDateString({strict:true}) from: string;
  @Matches(dayPattern) @IsDateString({strict:true}) to: string;
}

class Entry {
  @IsIn([...kinds]) kind: typeof kinds[number];
  @IsInt() @Min(0) @Max(2000000000) amount: number;
  @Matches(dayPattern) @IsDateString({strict:true}) day: string;
  @IsString() @MaxLength(240) note: string;
  @IsInt() @Min(0) revision: number;
}

function owner(me:Master) {
  if (me.role !== 'owner') throw new ForbiddenException();
}

// Amounts are integer kopecks. Repricing does not change receipts.
function totals(entries:Entry[]) {
  let price=0, paid=0, expenses=0;
  for (const e of entries) {
    switch (e.kind) {
      case 'price': price=e.amount; break;
      case 'payment': paid+=e.amount; break;
      case 'refund': paid-=e.amount; break;
      case 'expense': expenses+=e.amount; break;
      case 'recovery': expenses-=e.amount; break;
    }
  }
  return {price,paid,expenses,net:paid-expenses};
}

@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private db:DataSource) {}

  private async ledger(tx:EntityManager, orderId:string) {
    const rows:Entry[]=await tx.query(
      'SELECT revision,kind,amount,day::text,note,"createdAt" FROM finance_entries WHERE "orderId"=$1 ORDER BY revision',
      [orderId]);
    return {...totals(rows),revision:rows.length,entries:rows.reverse()};
  }

  @Get('orders/:id')
  async detail(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string) {
    owner(me);
    if (!await this.db.manager.existsBy(WorkOrder,{id,organizationId:me.organizationId})) throw new NotFoundException();
    return this.ledger(this.db.manager,id);
  }

  @Post('orders/:id')
  async record(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,@Body() dto:Entry) {
    owner(me);
    return this.db.transaction(async tx=>{
      const order=await tx.findOne(WorkOrder,{where:{id,organizationId:me.organizationId},lock:{mode:'pessimistic_write'}});
      if (!order) throw new NotFoundException();
      const state=await this.ledger(tx,id);
      if (state.revision!==dto.revision) throw new ConflictException('STALE_LEDGER');
      const {amount,kind,day,note}=dto;
      if ((kind!=='price' && !amount) ||
          (kind==='price' && amount<state.paid) ||
          (kind==='payment' && (order.stage==='cancelled' || state.paid+amount>state.price)) ||
          (kind==='refund' && amount>state.paid) ||
          (kind==='recovery' && amount>state.expenses)) {
        throw new BadRequestException('INVALID_AMOUNT');
      }
      await tx.query(`INSERT INTO finance_entries ("orderId",revision,kind,amount,day,note,actor)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,[id,state.revision+1,kind,amount,day,note.trim(),me.id]);
      return this.ledger(tx,id);
    });
  }

  @Get('reports')
  async reports(@CurrentMaster() me:Master,@Query() period:Period) {
    owner(me);
    const span=Date.parse(period.to)-Date.parse(period.from);
    if(!(span>=0 && span<=365*86400000)) throw new BadRequestException('PERIOD_LIMIT');
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const params=[me.organizationId,period.from,period.to];
    // Order timestamps are stored without an offset in the database session timezone.
    // Monetary transactions have their own explicit accounting date.
    return this.db.transaction('REPEATABLE READ',async tx=>{
      const orders=await tx.query(`SELECT w.id,w.title,w.stage,w."assigneeId",m.name AS assignee,
          concat_ws(' ',c."firstName",c."lastName") AS customer,
          to_char(w."createdAt"::timestamptz AT TIME ZONE $4,'YYYY-MM-DD') AS day
        FROM work_orders w JOIN masters m ON m.id=w."assigneeId" AND m."organizationId"=w."organizationId"
        JOIN clients c ON c.id=w."clientId" AND c."organizationId"=w."organizationId"
        WHERE w."organizationId"=$1
          AND w."createdAt">=(($2::date::timestamp AT TIME ZONE $4)::timestamp)
          AND w."createdAt"<((($3::date+1)::timestamp AT TIME ZONE $4)::timestamp)
        ORDER BY w."createdAt",w.id LIMIT 20001`,[...params,zone]);
      const entries=await tx.query(`SELECT e."orderId",e.kind,e.amount,e.day::text,e.note,
          w.title,w."assigneeId",m.name AS assignee,concat_ws(' ',c."firstName",c."lastName") AS customer
        FROM finance_entries e JOIN work_orders w ON w.id=e."orderId"
        JOIN masters m ON m.id=w."assigneeId" AND m."organizationId"=w."organizationId"
        JOIN clients c ON c.id=w."clientId" AND c."organizationId"=w."organizationId"
        WHERE w."organizationId"=$1 AND e.day BETWEEN $2 AND $3 AND e.kind!='price'
        ORDER BY e.day,e."createdAt",e."orderId",e.revision LIMIT 20001`,params);
      if(orders.length>20000||entries.length>20000) throw new BadRequestException('REPORT_TOO_LARGE');
      return {...period,zone,orders,entries};
    });
  }

  @Get()
  async summary(@CurrentMaster() me:Master,@Query() period:Period) {
    owner(me);
    if (period.from>period.to) throw new BadRequestException();
    return this.db.transaction('REPEATABLE READ',async tx=>{
      const entries=await tx.query(`SELECT e."orderId", e.kind,e.amount,e.day::text,e.note,e.revision,
          w.title,concat_ws(' ',c."firstName",c."lastName") AS customer
        FROM finance_entries e JOIN work_orders w ON w.id=e."orderId"
        JOIN clients c ON c.id=w."clientId"
        WHERE w."organizationId"=$1 AND e.day BETWEEN $2 AND $3 AND e.kind!='price'
        ORDER BY e.day DESC,e."createdAt" DESC`,[me.organizationId,period.from,period.to]);
      const {paid,expenses,net}=totals(entries);
      // Balances include all operations, independent of the selected cash-flow period.
      const balances=await tx.query(`WITH accounts AS (
        SELECT w.id AS "orderId",w.title,w.stage,concat_ws(' ',c."firstName",c."lastName") AS customer,
          coalesce((array_agg(e.amount ORDER BY e.revision DESC) FILTER (WHERE e.kind='price'))[1],0) AS price,
          sum(CASE e.kind WHEN 'payment' THEN e.amount WHEN 'refund' THEN -e.amount ELSE 0 END) AS paid
        FROM work_orders w JOIN clients c ON c.id=w."clientId" JOIN finance_entries e ON e."orderId"=w.id
        WHERE w."organizationId"=$1 GROUP BY w.id,c.id)
        SELECT *,paid::integer AS received,
          (CASE WHEN stage='cancelled' THEN -paid ELSE price-paid END)::integer AS due
        FROM accounts WHERE CASE WHEN stage='cancelled' THEN paid<>0 ELSE price<>paid END
        ORDER BY due DESC,customer`,[me.organizationId]);
      return {paid,expenses,net,entries,balances};
    });
  }
}
