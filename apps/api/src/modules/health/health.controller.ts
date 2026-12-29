import { version } from '../../version';
import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  async check() {
    const dbOk = this.dataSource.isInitialized;
    return {
      status: 'ok',
      version,
      db: dbOk ? 'ok' : 'error',
      timestamp: new Date().toISOString(),
    };
  }
}
