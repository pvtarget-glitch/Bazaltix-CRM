// create-bulk-slots.dto.ts
import { IsArray, IsDateString, IsInt, IsOptional, IsString, Min, Max } from 'class-validator';

export class CreateBulkSlotsDto {
  @IsArray()
  @IsDateString({}, { each: true })
  startTimes: string[];

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  serviceId?: string;
}
