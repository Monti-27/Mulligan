import { normalizePriceE8 } from '@mulligan/sdk';
import type { PriceTick } from '@mulligan/schemas';
import type { OraclePrice, SignedPriceUpdate } from '../../contracts/index.js';
import type { FeedUpdate } from '../../infra/pyth/hermes.service.js';

/** Hermes parsed price -> OraclePrice. Null when the normalized price is not positive. */
export function toOraclePrice(symbol: string, update: FeedUpdate): OraclePrice | null {
  const { price, conf, expo, publish_time } = update.parsed.price;
  try {
    const priceE8 = normalizePriceE8(BigInt(price), expo);
    const confE8 = normalizeConf(BigInt(conf), expo);
    return { symbol, priceE8, confE8, publishTime: publish_time, price: Number(priceE8) / 1e8 };
  } catch {
    return null;
  }
}

/** Same scaling as the price, but a confidence that floors to 0 is valid (normalizePriceE8 throws). */
function normalizeConf(value: bigint, expo: number): bigint {
  try {
    return normalizePriceE8(value, expo);
  } catch {
    return 0n;
  }
}

export function toTick(price: OraclePrice): PriceTick {
  return {
    symbol: price.symbol,
    priceE8: price.priceE8.toString(),
    confE8: price.confE8.toString(),
    price: price.price,
    publishTime: price.publishTime,
  };
}

export function toSignedUpdate(update: FeedUpdate, price: OraclePrice): SignedPriceUpdate {
  return { updates: update.updates, publishTime: price.publishTime, priceE8: price.priceE8 };
}
