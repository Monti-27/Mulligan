import type { Candle } from '@mulligan/schemas';

export const MINUTE_S = 60;

export const RESOLUTION_SECONDS = {
  '1m': MINUTE_S,
  '5m': 5 * MINUTE_S,
  '15m': 15 * MINUTE_S,
  '1h': 60 * MINUTE_S,
} as const;
export type Resolution = keyof typeof RESOLUTION_SECONDS;

/** Start of the bucket (unix seconds) that contains `unixS`. */
export function bucketOf(unixS: number, bucketS: number): number {
  return Math.floor(unixS / bucketS) * bucketS;
}

/** Folds one price into the candle of its minute; starts a new candle when the minute differs. */
export function applyTick(current: Candle | undefined, unixS: number, price: number): Candle {
  const minute = bucketOf(unixS, MINUTE_S);
  if (!current || current.time !== minute) {
    return { time: minute, open: price, high: price, low: price, close: price };
  }
  return {
    time: minute,
    open: current.open,
    high: Math.max(current.high, price),
    low: Math.min(current.low, price),
    close: price,
  };
}

/**
 * Aggregates 1-minute candles into `resolution` buckets: open of the first minute, close of the
 * last, extreme high and low. Input must be sorted by time; output is sorted by time.
 */
export function aggregate(minutes: readonly Candle[], resolution: Resolution): Candle[] {
  const bucketS = RESOLUTION_SECONDS[resolution];
  const out: Candle[] = [];
  for (const c of minutes) {
    const time = bucketOf(c.time, bucketS);
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, c.high);
      last.low = Math.min(last.low, c.low);
      last.close = c.close;
    } else {
      out.push({ time, open: c.open, high: c.high, low: c.low, close: c.close });
    }
  }
  return out;
}
