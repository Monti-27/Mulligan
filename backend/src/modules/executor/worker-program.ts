import type { Address, Instruction } from '@solana/kit';

/** What every executor-signed price instruction needs (accounts other than PDAs). */
export interface PricedInput {
  position: Address;
  owner: Address;
  market: Address;
  usdcMint: Address;
  /** PriceUpdateV2 account posted by PythSolanaReceiver in the same flow. */
  priceUpdate: Address;
}

export type FillKind = 'open' | 'close' | 'mulligan';

/** Market risk fields the API Market shape does not carry (needed by the sigma job). */
export interface MarketSigmaState {
  sigmaDailyBps: number;
  sigmaFloorBps: number;
  sigmaMaxStepBps: number;
}

/**
 * Every call into the generated Mulligan client made by the A3 workers goes through this interface
 * (implemented in worker-program.codama.ts), so a Codama name change touches one file.
 * The executor signer is the signer (and fee payer) of all of them.
 */
export interface WorkerProgram {
  execute(kind: FillKind, input: PricedInput): Promise<Instruction>;
  liquidate(input: PricedInput): Promise<Instruction>;
  setSigma(input: { market: Address; sigmaDailyBps: number }): Promise<Instruction>;
  closeSettled(input: { position: Address; rentPayer: Address }): Promise<Instruction>;
  fetchMarketSigma(market: Address): Promise<MarketSigmaState | null>;
}

export const WORKER_PROGRAM = Symbol('WORKER_PROGRAM');
