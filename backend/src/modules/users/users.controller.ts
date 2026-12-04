import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ApiRoutes, UserResponse, WalletParams } from '@mulligan/schemas';
import { z } from 'zod';
import { CHAIN_READER, type ChainReader } from '../../contracts/index.js';

@Controller()
export class UsersController {
  constructor(@Inject(CHAIN_READER) private readonly chain: ChainReader) {}

  /** Always answers, also for wallets that never traded (zero balances, nonce 0). */
  @Get(ApiRoutes.user.path)
  async one(
    @Param({ schema: WalletParams }) params: z.infer<typeof WalletParams>,
  ): Promise<UserResponse> {
    return UserResponse.parse(await this.chain.getUser(params.wallet));
  }
}
