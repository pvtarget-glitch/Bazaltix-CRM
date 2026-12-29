import { Transform, Type } from 'class-transformer';
import { CreateServiceDto } from '../../services/dto/create-service.dto';
import { IsIn, IsOptional, IsObject, ValidateNested, IsByteLength, Max, IsEmail, IsString, MinLength, MaxLength } from 'class-validator';

const trim = () => Transform(({value}) => typeof value === 'string' ? value.trim() : value);

class InitialService extends CreateServiceDto {
  @trim()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @Max(99999999)
  price: number;
}

export class RegisterDto {
  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  organization: string;

  @trim()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name: string;

  @Transform(({value}) => typeof value === "string" ? value.trim().toLowerCase() : value)
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @IsByteLength(8, 72)
  password: string;

  @IsOptional()
  @IsIn(['ru', 'en'])
  language?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => InitialService)
  service?: InitialService;
}
