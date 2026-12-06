import type { Candle } from "@mulligan/schemas";

export interface WindowStats {
  /** Hours actually covered by the data, capped at 24. Drives the "24h" label honestly. */
  hours: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  /** Quote (USD) volume over the window, when the source reports volume. */
  volumeUsd: number | null;
}

const DAY_S = 86_400;

/** Change, high and low over the last 24 h of candles (or what the history covers), merged with the live price. */
export function windowStats(candles: Candle[], live: number | null): WindowStats | null {
  const last = candles[candles.length - 1];
  if (!last) return null;
  const from = last.time - DAY_S;
  const inWindow = candles.filter((c) => c.time > from);
  const first = inWindow[0] ?? last;
  const price = live ?? last.close;
  const high = Math.max(price, ...inWindow.map((c) => c.high));
  const low = Math.min(price, ...inWindow.map((c) => c.low));
  const spanS = last.time - first.time + (inWindow.length > 1 ? (last.time - first.time) / (inWindow.length - 1) : 0);
  return {
    hours: Math.max(1, Math.min(24, Math.round(spanS / 3600))),
    open: first.open,
    high,
    low,
    volumeUsd: inWindow.some((c) => c.volume !== undefined) ? inWindow.reduce((sum, c) => sum + (c.volume ?? 0) * c.close, 0) : null,
    change: price - first.open,
    changePct: ((price - first.open) / first.open) * 100,
  };
}
