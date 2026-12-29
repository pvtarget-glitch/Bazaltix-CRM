import { Type } from 'class-transformer';
import { IsArray, IsInt, IsString, IsBoolean, Min, Max, ValidateNested } from 'class-validator';

export class TemplateDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsString()
  startTime: string;

  @IsString()
  endTime: string;

  @IsInt()
  @Min(15)
  @Max(240)
  slotDurationMinutes: number;

  @IsBoolean()
  isActive: boolean;
}

export class UpsertTemplateDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateDto)
  templates: TemplateDto[];
}
