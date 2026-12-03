import type { Observable } from 'rxjs';
import type { PriceTick } from '@mulligan/schemas';

export interface OraclePrice {
  symbol: string;
  priceE8: bigint;
  confE8: bigint;
  publishTime: number;
  /** Display-only float. */
  price: number;
}

export interface SignedPriceUpdate {
  /** Base64 Hermes accumulator updates, ready for PythSolanaReceiver.addPostPriceUpdates. */
  updates: string[];
  publishTime: number;
  priceE8: bigint;
}

/** Implemented by A3 (price module). Provided globally under PRICE_FEED. */
export interface PriceFeed {
  latest(symbol: string): OraclePrice | null;
  readonly ticks$: Observable<PriceTick>;
  /** Realized daily volatility in bps from stored 1-minute candles, or null if too little data. */
  realizedSigmaDailyBps(symbol: string): Promise<number | null>;
  /**
   * Resolves with the first signed update whose publish_time is strictly greater than
   * afterUnixS, polling Hermes until timeoutMs. Resolves null on timeout.
   */
  fetchUpdateAfter(symbol: string, afterUnixS: number, timeoutMs: number): Promise<SignedPriceUpdate | null>;
}
