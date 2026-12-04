import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import {
  ApiRoutes,
  LpDepositRequest,
  LpWithdrawRequest,
  PoolResponse,
} from '@mulligan/schemas';
import { Authed, UserId } from '../auth/authed.decorator.js';
import { PoolService } from './pool.service.js';

@Controller()
export class PoolController {
  constructor(@Inject(PoolService) private readonly pool: PoolService) {}

  @Get(ApiRoutes.pool.path)
  async get() {
    return PoolResponse.parse(await this.pool.get());
  }

  @Post(ApiRoutes.lpDeposit.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  deposit(
    @UserId() userId: string,
    @Body({ schema: LpDepositRequest }) body: LpDepositRequest,
  ) {
    return this.pool.deposit(userId, body);
  }

  @Post(ApiRoutes.lpWithdraw.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  withdraw(
    @UserId() userId: string,
    @Body({ schema: LpWithdrawRequest }) body: LpWithdrawRequest,
  ) {
    return this.pool.withdraw(userId, body);
  }
}
