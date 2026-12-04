import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import { ApiRoutes, FaucetRequest } from '@mulligan/schemas';
import { Authed, UserId } from '../auth/authed.decorator.js';
import { FaucetService } from './faucet.service.js';

@Controller()
export class FaucetController {
  constructor(@Inject(FaucetService) private readonly faucet: FaucetService) {}

  /** Limited per Privy user (RATE_LIMIT_FAUCET_PER_DAY) on top of the per-wallet on-chain cooldown. */
  @Post(ApiRoutes.faucet.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'faucet' })
  request(
    @UserId() userId: string,
    @Body({ schema: FaucetRequest }) body: FaucetRequest,
  ) {
    return this.faucet.request(userId, body);
  }
}
