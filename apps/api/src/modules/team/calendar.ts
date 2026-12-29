import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { IsDateString, IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';
import { EntityManager } from 'typeorm';
import { Master } from '../masters/entities/master.entity';

export class Planning {
  @ValidateIf((_,v)=>v!==undefined && v!==null)
  @IsDateString({strict:true}) @Matches(/(Z|[+-]\d\d:\d\d)$/)
  startsAt?: string | null;

  @ValidateIf((_,v)=>v!==undefined) @IsInt() @Min(15) @Max(480)
  durationMinutes?: number;

}
export function windowFor(dto:Planning) {
  if (dto.startsAt == null) {
    if (dto.durationMinutes !== undefined) throw new BadRequestException();
    return {startsAt:null,endsAt:null};
  }
  const startsAt = new Date(dto.startsAt);
  if (!Number.isFinite(+startsAt)) throw new BadRequestException();
  return {startsAt, endsAt:new Date(+startsAt+(dto.durationMinutes ?? 60)*60000)};
}

// Lock the same employee before checking availability in both booking paths.
// READ COMMITTED then sees the preceding writer's committed interval.
export async function lockCalendar(tx:EntityManager,id:string,organizationId?:string) {
  const member = await tx.findOne(Master,{where:{id,isActive:true,...(organizationId?{organizationId}:{})},
    lock:{mode:'for_no_key_update'}});
  if (!member) throw new NotFoundException('Assignee unavailable');
  return member;
}

export async function checkTime(tx:EntityManager,id:string,start:Date,end:Date,except?:string) {
  const rows = await tx.query(`SELECT 1 FROM work_orders
    WHERE "assigneeId"=$1 AND stage!='cancelled' AND "startsAt"<$3 AND "endsAt">$2
      AND ($4::uuid IS NULL OR id!=$4)
    UNION ALL SELECT 1 FROM slots WHERE "masterId"=$1 AND status!='free'
      AND "startsAt"<$3 AND "endsAt">$2 LIMIT 1`,[id,start,end,except??null]);
  if (rows.length) throw new ConflictException('TIME_BUSY');
}

export const availableSlot = `NOT EXISTS (SELECT 1 FROM work_orders w
  WHERE w."assigneeId"=slot."masterId" AND w.stage!='cancelled'
  AND w."startsAt"<slot."endsAt" AND w."endsAt">slot."startsAt")
  AND NOT EXISTS (SELECT 1 FROM slots busy WHERE busy."masterId"=slot."masterId"
  AND busy.status!='free' AND busy."startsAt"<slot."endsAt" AND busy."endsAt">slot."startsAt")`;
