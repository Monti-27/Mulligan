import { Inject, Injectable } from '@nestjs/common';
import { address } from '@solana/kit';
import type { FaucetRequest, UnsignedTx } from '@mulligan/schemas';
import { programRuleViolation } from '../../common/program-errors.js';
import { CHAIN_READER, type ChainReader } from '../../contracts/index.js';
import {
  MULLIGAN_PROGRAM,
  type MulliganProgram,
} from '../../infra/solana/program-types.js';
import { TxBuilderService } from '../tx/tx-builder.service.js';

/** Builds the devnet `faucet` transaction (test USDC), honouring the on-chain cooldown. */
@Injectable()
export class FaucetService {
  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(MULLIGAN_PROGRAM) private readonly program: MulliganProgram,
    @Inject(TxBuilderService) private readonly txs: TxBuilderService,
  ) {}

  async request(userId: string, req: FaucetRequest): Promise<UnsignedTx> {
    const wallet = address(req.wallet);
    const [config, user] = await Promise.all([
      this.chain.getConfig(),
      this.program.fetchUserAccount(wallet),
    ]);
    if (user && user.lastFaucetAt > 0n) {
      const canFaucetAt = Number(user.lastFaucetAt) + config.faucetCooldownS;
      if (Math.floor(Date.now() / 1000) < canFaucetAt)
        throw programRuleViolation('FaucetCooldown', { canFaucetAt });
    }
    const instruction = await this.program.faucet({
      owner: wallet,
      usdcMint: address(config.usdcMint),
    });
    return this.txs.build({
      wallet,
      userId,
      kind: 'faucet',
      position: null,
      instructions: [instruction],
    });
  }
}
