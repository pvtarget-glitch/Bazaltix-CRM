// block-range.dto.ts
import { IsDateString } from 'class-validator';

export class BlockRangeDto {
  @IsDateString()
  from: string;

  @IsDateString()
  to: string;
}
