import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { SlotStatus } from '../entities/slot.entity';

export class SlotsQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsEnum(SlotStatus)
  status?: SlotStatus;
}
