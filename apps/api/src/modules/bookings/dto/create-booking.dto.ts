// create-booking.dto.ts
import { IsString, IsOptional } from 'class-validator';

export class CreateBookingDto {
  @IsString()
  slotId: string;

  @IsString()
  clientTelegramId: string;

  @IsString()
  clientFirstName: string;

  @IsOptional()
  @IsString()
  clientLastName?: string;

  @IsOptional()
  @IsString()
  clientUsername?: string;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
