import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Master } from '../../modules/masters/entities/master.entity';

export const CurrentMaster = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Master => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
