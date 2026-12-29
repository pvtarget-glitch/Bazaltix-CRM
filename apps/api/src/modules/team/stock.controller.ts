import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards
} from '@nestjs/common';
import { IsIn, IsInt, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { DataSource, EntityManager } from 'typeorm';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentMaster } from '../../common/decorators/current-master.decorator';
import { Master } from '../masters/entities/master.entity';
import { WorkOrder } from './entities';

// Inventory quantities use thousandths of the selected unit.
const limit=2000000000;
class ItemFields {
  @IsString() @Matches(/\S/) @MaxLength(120) name:string;
  @IsString() @Matches(/\S/) @MaxLength(48) sku:string;
  @IsInt() @Min(0) @Max(limit) minimum:number;
}
class NewItem extends ItemFields {
  @IsIn(['pcs','kg','m','l']) unit:string;
}
class EditItem extends ItemFields {
  @IsInt() @Min(0) revision:number;
}
class OrderFilter {
  @ValidateIf((_,v)=>v!==undefined) @IsUUID() orderId?:string;
}
class Move extends OrderFilter {
  @IsInt() @Min(0) revision:number;
  @IsInt() @Min(1) @Max(limit) quantity:number;
  @IsIn(['receive','loss','issue','return']) kind:'receive'|'loss'|'issue'|'return';
  @IsString() @MaxLength(200) note:string;
}
function skuOf(dto:ItemFields){
  const sku=dto.sku.trim().toUpperCase();
  if(sku.length>48) throw new BadRequestException();
  return sku;
}
function checkUnit(unit:string,value:number){
  if(unit==='pcs' && value%1000) throw new BadRequestException('WHOLE_ONLY');
}

@Controller('stock')
@UseGuards(JwtAuthGuard)
export class StockController {
  constructor(private db:DataSource) {}

  @Get()
  async list(@CurrentMaster() me:Master,@Query() filter:OrderFilter){
    const org=me.organizationId;
    const orderId=filter.orderId??null;
    return this.db.transaction('REPEATABLE READ',async tx=>{
      if(orderId && !await tx.existsBy(WorkOrder,{id:orderId,organizationId:org})) throw new NotFoundException();
      const items=await tx.query(`SELECT i.*,
        coalesce((SELECT -sum(delta) FROM stock_moves WHERE item=i.id AND "orderId"=$2),0)::float8 AS used
        FROM stock_items i WHERE org=$1 ORDER BY name,sku`,[org,orderId]);
      const moves=await tx.query(`SELECT m.item,m.revision,m.delta,m.kind,m.note,m."createdAt",m."orderId",
        w.title,a.name AS actor,i.sku,i.name,i.unit FROM stock_moves m
        JOIN stock_items i ON i.id=m.item JOIN masters a ON a.id=m.actor
        LEFT JOIN work_orders w ON w.id=m."orderId"
        WHERE i.org=$1 AND ($2::uuid IS NULL OR m."orderId"=$2)
        ORDER BY m."createdAt" DESC LIMIT 100`,[org,orderId]);
      return {items,moves};
    });
  }

  @Post()
  async create(@CurrentMaster() me:Master,@Body() dto:NewItem){
    if(me.role!=='owner')throw new ForbiddenException();
    checkUnit(dto.unit,dto.minimum);
    const [item]=await this.db.query(`INSERT INTO stock_items (org,sku,name,unit,minimum)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING *`,
      [me.organizationId,skuOf(dto),dto.name.trim(),dto.unit,dto.minimum]);
    if(!item) throw new ConflictException('DUPLICATE_SKU');
    return item;
  }

  private async lock(tx:EntityManager,org:string,id:string,revision:number){
    const [item]=await tx.query('SELECT * FROM stock_items WHERE org=$1 AND id=$2 FOR UPDATE',[org,id]);
    if(!item)throw new NotFoundException();
    if(item.revision!==revision)throw new ConflictException('STALE_STOCK');
    return item;
  }

  @Patch(':id')
  async edit(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,@Body() dto:EditItem){
    if(me.role!=='owner')throw new ForbiddenException();
    try {
      return await this.db.transaction(async tx=>{
        const item=await this.lock(tx,me.organizationId,id,dto.revision);
        checkUnit(item.unit,dto.minimum);
        await tx.query('UPDATE stock_items SET name=$2,sku=$3,minimum=$4,revision=revision+1 WHERE id=$1',
          [id,dto.name.trim(),skuOf(dto),dto.minimum]);
        return {id};
      });
    } catch(e) {
      if(e.code==='23505')throw new ConflictException('DUPLICATE_SKU');
      throw e;
    }
  }

  @Post(':id/moves')
  async move(@CurrentMaster() me:Master,@Param('id',ParseUUIDPipe) id:string,@Body() dto:Move){
    const {orderId,kind,quantity,revision}=dto;
    if(Boolean(orderId)!==['issue','return'].includes(kind))throw new BadRequestException();
    if(!orderId && me.role!=='owner')throw new ForbiddenException();
    return this.db.transaction(async tx=>{
      if(orderId){
        const order=await tx.findOne(WorkOrder,{where:{id:orderId,organizationId:me.organizationId},
          lock:{mode:'pessimistic_write'}});
        if(!order)throw new NotFoundException();
        if(me.role!=='owner' && order.assigneeId!==me.id)throw new ForbiddenException();
        if(kind==='issue' && order.stage==='cancelled')throw new ConflictException('CANCELLED');
      }
      const item=await this.lock(tx,me.organizationId,id,revision);
      checkUnit(item.unit,quantity);
      if(kind==='return'){
        const [row]=await tx.query('SELECT coalesce(-sum(delta),0) AS used FROM stock_moves WHERE item=$1 AND "orderId"=$2',[id,orderId]);
        if(quantity>Number(row.used))throw new ConflictException('EXCESS_RETURN');
      }
      const delta=['issue','loss'].includes(kind)?-quantity:quantity;
      const balance=item.balance+delta;
      if(balance<0||balance>limit)throw new ConflictException('STOCK_LIMIT');
      await tx.query('UPDATE stock_items SET balance=$2,revision=revision+1 WHERE id=$1',[id,balance]);
      await tx.query(`INSERT INTO stock_moves (item,revision,actor,"orderId",kind,delta,note)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`,[id,revision+1,me.id,orderId??null,kind,delta,dto.note.trim()]);
      return {id,balance,revision:revision+1};
    });
  }
}
