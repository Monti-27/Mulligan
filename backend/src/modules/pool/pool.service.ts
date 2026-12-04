import { Inject, Injectable } from '@nestjs/common';
import { address } from '@solana/kit';
import type {
  LpDepositRequest,
  LpWithdrawRequest,
  Pool,
  UnsignedTx,
} from '@mulligan/schemas';
import { lpAmountForWithdraw, withdrawKeepsUtilization } from '@mulligan/sdk';
import { badRequest } from '../../common/api-exception.js';
import { programRuleViolation } from '../../common/program-errors.js';
import { CHAIN_READER, type ChainReader } from '../../contracts/index.js';
import { createPdas, type Pdas } from '../../infra/solana/pdas.js';
import {
  MULLIGAN_PROGRAM,
  type MulliganProgram,
} from '../../infra/solana/program-types.js';
import { TxBuilderService } from '../tx/tx-builder.service.js';

/** GET /pool data and the lp_deposit / lp_withdraw transactions. */
@Injectable()
export class PoolService {
  private readonly pdas: Pdas;

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(MULLIGAN_PROGRAM) private readonly program: MulliganProgram,
    @Inject(TxBuilderService) private readonly txs: TxBuilderService,
  ) {
    this.pdas = createPdas(program.address);
  }

  get(): Promise<Pool> {
    return this.chain.getPool();
  }

  async deposit(userId: string, req: LpDepositRequest): Promise<UnsignedTx> {
    const amount = BigInt(req.amount);
    if (amount === 0n)
      throw badRequest(
        'invalid_amount',
        'Deposit amount must be greater than zero',
      );
    const wallet = address(req.wallet);
    const [config, lpMint] = await Promise.all([
      this.chain.getConfig(),
      this.pdas.lpMint(),
    ]);
    const instruction = await this.program.lpDeposit({
      owner: wallet,
      usdcMint: address(config.usdcMint),
      lpMint,
      amount,
    });
    return this.txs.build({
      wallet,
      userId,
      kind: 'lp_deposit',
      position: null,
      instructions: [instruction],
    });
  }

  async withdraw(userId: string, req: LpWithdrawRequest): Promise<UnsignedTx> {
    const shares = BigInt(req.shares);
    if (shares === 0n)
      throw badRequest(
        'invalid_amount',
        'Withdraw shares must be greater than zero',
      );
    const wallet = address(req.wallet);
    const [config, pool, lpMint] = await Promise.all([
      this.chain.getConfig(),
      this.chain.getPool(),
      this.pdas.lpMint(),
    ]);
    const supply = BigInt(pool.lpSupply);
    if (supply === 0n || shares > supply)
      throw badRequest(
        'invalid_amount',
        'More shares than the pool has issued',
      );
    const amount = lpAmountForWithdraw({
      shares,
      supply,
      totalAssets: BigInt(pool.totalAssets),
    });
    const keeps = withdrawKeepsUtilization({
      totalAssets: BigInt(pool.totalAssets),
      amount,
      reserved: BigInt(pool.reserved),
      maxUtilizationBps: pool.maxUtilizationBps,
    });
    if (!keeps)
      throw programRuleViolation('WithdrawExceedsFree', {
        amount: amount.toString(),
      });
    const instruction = await this.program.lpWithdraw({
      owner: wallet,
      usdcMint: address(config.usdcMint),
      lpMint,
      shares,
    });
    return this.txs.build({
      wallet,
      userId,
      kind: 'lp_withdraw',
      position: null,
      instructions: [instruction],
    });
  }
}
