/**
 * Results of the Mulligan pricing backtest (project doc "backtest-2026-12-01").
 * Binance spot SOLUSDT, 1-minute candles, 129,600 rows, 2026-09-01 to 2026-11-30 UTC.
 * Every minute is a possible entry; payouts are average refund as % of position size.
 * Binance spot is a proxy: the program settles on Pyth.
 */
export const BACKTEST = {
  window: "Sep 1 to Nov 30, 2026",
  rows: 129_600,
  venue: "Binance SOLUSDT, 1-minute candles",
  measuredSigmaDaily: 0.0331,
  windows: [
    { seconds: 600, label: "10 min", holdToEnd: { long: 0.093, short: 0.091 }, perfectTiming: { long: 0.183, short: 0.18 } },
    { seconds: 3600, label: "1 hour", holdToEnd: { long: 0.228, short: 0.215 }, perfectTiming: { long: 0.479, short: 0.452 } },
  ],
} as const;

/** 1/sqrt(2*pi), the at-the-money option factor the program uses (SPEC 3.4). */
const ATM = 0.3989423;

/** Fair cost of an mulligan as % of size: 0.3989 * sigma_day * sqrt(T / 1 day). */
export function fairMulliganPct(sigmaDaily: number, seconds: number): number {
  return ATM * sigmaDaily * Math.sqrt(seconds / 86_400) * 100;
}
