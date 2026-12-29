// create-slot.dto.ts
import { IsDateString, IsOptional, IsString, IsInt, Min, Max } from 'class-validator';

export class CreateSlotDto {
  @IsDateString()
  startsAt: string; // ISO: "2025-02-13T09:00:00"

  @IsOptional()
  @IsInt()
  @Min(15)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
