import { Transform } from 'class-transformer';
// dto/register.dto.ts
import { IsEmail, IsString, MinLength, MaxLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  organization: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name: string;

  @Transform(({value}) => typeof value === "string" ? value.trim().toLowerCase() : value)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;
}
