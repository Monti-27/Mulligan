/**
 * Realized volatility, shared by the backend keeper (set_sigma) and the frontend paper market,
 * so both price an mulligan from the same estimate.
 */

const MINUTE_S = 60;
const MINUTES_PER_DAY = 1440;
const BPS = 10_000;

export interface MinuteClose {
  /** Unix seconds of the minute's start. */
  minute: number;
  close: number;
}

/**
 * Realized daily volatility in bps: sample standard deviation of 1-minute log returns, scaled by
 * sqrt(1440). A return across a gap of g minutes is divided by sqrt(g) so missing minutes do not
 * inflate the estimate. Null with fewer than two returns. Input must be sorted by minute.
 */
export function realizedSigmaDailyBps(closes: readonly MinuteClose[]): number | null {
  const returns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    const cur = closes[i];
    if (!prev || !cur || prev.close <= 0 || cur.close <= 0) continue;
    const gap = (cur.minute - prev.minute) / MINUTE_S;
    if (gap <= 0) continue;
    returns.push(Math.log(cur.close / prev.close) / Math.sqrt(gap));
  }
  if (returns.length < 2) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.round(Math.sqrt(variance) * Math.sqrt(MINUTES_PER_DAY) * BPS);
}
