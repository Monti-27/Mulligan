import { Inject, Injectable } from '@nestjs/common';
import type { Address, Instruction } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS, findAssociatedTokenPda } from '@solana-program/token';
import {
  fetchMaybeMarket,
  getCloseSettledInstruction,
  getExecuteCloseInstruction,
  getExecuteOpenInstruction,
  getExecuteMulliganInstruction,
  getLiquidateInstruction,
  getSetSigmaInstruction,
} from '@mulligan/sdk';
import { SOLANA_CLIENT, type SolanaClient } from '../../contracts/index.js';
import { createPdas, type Pdas } from '../../infra/solana/pdas.js';
import type { FillKind, MarketSigmaState, PricedInput, WorkerProgram } from './worker-program.js';

/**
 * The only file of the A3 workers that names generated client functions (SPEC 3.7). Same
 * account patterns as A2's infra/solana/program.ts: explicit accounts, PDAs from A2's createPdas
 * against PROGRAM_ID, and owner_usdc = the owner's associated token account for config.usdc_mint.
 */
@Injectable()
export class CodamaWorkerProgram implements WorkerProgram {
  private readonly programAddress: Address;
  private readonly pdas: Pdas;

  constructor(@Inject(SOLANA_CLIENT) private readonly solana: SolanaClient) {
    this.programAddress = solana.programAddress;
    this.pdas = createPdas(solana.programAddress);
  }

  async execute(kind: FillKind, input: PricedInput): Promise<Instruction> {
    const accounts = await this.pricedAccounts(input);
    const config = { programAddress: this.programAddress };
    const executor = this.solana.executorSigner;
    switch (kind) {
      case 'open':
        return getExecuteOpenInstruction({ executor, ...accounts }, config);
      case 'close': {
        const { userAccount: _unused, ...closeAccounts } = accounts;
        return getExecuteCloseInstruction({ executor, ...closeAccounts }, config);
      }
      case 'mulligan':
        return getExecuteMulliganInstruction({ executor, ...accounts }, config);
    }
  }

  async liquidate(input: PricedInput): Promise<Instruction> {
    const accounts = await this.pricedAccounts(input);
    return getLiquidateInstruction(
      { liquidator: this.solana.executorSigner, ...accounts },
      { programAddress: this.programAddress },
    );
  }

  async setSigma(input: { market: Address; sigmaDailyBps: number }): Promise<Instruction> {
    return getSetSigmaInstruction(
      {
        executor: this.solana.executorSigner,
        config: await this.pdas.config(),
        market: input.market,
        sigmaDailyBps: input.sigmaDailyBps,
      },
      { programAddress: this.programAddress },
    );
  }

  async closeSettled(input: { position: Address; rentPayer: Address }): Promise<Instruction> {
    return getCloseSettledInstruction(
      {
        closer: this.solana.executorSigner,
        config: await this.pdas.config(),
        position: input.position,
        rentPayer: input.rentPayer,
      },
      { programAddress: this.programAddress },
    );
  }

  async fetchMarketSigma(market: Address): Promise<MarketSigmaState | null> {
    const account = await fetchMaybeMarket(this.solana.rpc, market);
    if (!account.exists) return null;
    const { sigmaDailyBps, sigmaFloorBps, sigmaMaxStepBps } = account.data;
    return { sigmaDailyBps, sigmaFloorBps, sigmaMaxStepBps };
  }

  private async pricedAccounts(input: PricedInput) {
    const [config, pool, vault, userAccount, [ownerUsdc]] = await Promise.all([
      this.pdas.config(),
      this.pdas.pool(),
      this.pdas.vault(),
      this.pdas.user(input.owner),
      findAssociatedTokenPda({ owner: input.owner, mint: input.usdcMint, tokenProgram: TOKEN_PROGRAM_ADDRESS }),
    ]);
    return {
      config,
      market: input.market,
      pool,
      vault,
      position: input.position,
      userAccount,
      ownerUsdc,
      priceUpdate: input.priceUpdate,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    };
  }
}
