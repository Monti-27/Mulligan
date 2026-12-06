"use client";

import type { Candle } from "@mulligan/schemas";
import { useId, useMemo } from "react";
import { usePrice, usePriceHistory } from "@/features/price/hooks/use-price";
import { DEFAULT_MARKET } from "@/lib/markets/registry";

const W = 1000;
const H = 340;
const PAD_Y = 36;
/** One mulligan window of 5-minute candles: the example trade must sit inside it. */
const WINDOW_BARS = 12;

interface Example {
  index: number;
  side: "long" | "short";
  entry: number;
  now: number;
  minutesAgo: number;
}

/**
 * The trade that would hurt most right now if opened inside the last hour: a long at the
 * recent high, or a short at the recent low. Real candles, so the story changes with the market.
 */
function pickExample(closes: number[], stepS: number): Example | null {
  const n = closes.length;
  const now = closes[n - 1];
  if (n < WINDOW_BARS + 2 || now === undefined) return null;
  let hi = -1;
  let lo = -1;
  for (let i = n - 1 - WINDOW_BARS; i < n - 1; i++) {
    if (hi < 0 || (closes[i] ?? 0) > (closes[hi] ?? 0)) hi = i;
    if (lo < 0 || (closes[i] ?? Infinity) < (closes[lo] ?? Infinity)) lo = i;
  }
  const longLoss = (closes[hi] ?? now) - now;
  const shortLoss = now - (closes[lo] ?? now);
  const index = longLoss >= shortLoss ? hi : lo;
  const entry = closes[index];
  if (entry === undefined || Math.abs(entry - now) / now < 0.0005) return null;
  return { index, side: longLoss >= shortLoss ? "long" : "short", entry, now, minutesAgo: Math.round(((n - 1 - index) * stepS) / 60) };
}

export function useHeroSeries() {
  const history = usePriceHistory(DEFAULT_MARKET, "5m");
  const { tick } = usePrice(DEFAULT_MARKET);
  return useMemo(() => {
    const candles: Candle[] = history.data?.candles ?? [];
    if (candles.length < 20) return null;
    const closes = candles.map((c) => c.close);
    if (tick) closes[closes.length - 1] = tick.price;
    return { closes, example: pickExample(closes, 300) };
  }, [history.data, tick]);
}

/** Real SOL price over the last day as a glowing line, with the mulligan drawn over the worst recent entry. */
export function HeroChart({ series }: { series: ReturnType<typeof useHeroSeries> }) {
  const uid = useId().replace(/:/g, "");
  const geo = useMemo(() => {
    if (!series) return null;
    const { closes, example } = series;
    const min = Math.min(...closes);
    const max = Math.max(...closes);
    const span = max - min || 1;
    const x = (i: number) => (i / (closes.length - 1)) * W;
    const y = (v: number) => PAD_Y + (1 - (v - min) / span) * (H - PAD_Y * 2);
    const line = closes.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const area = `${line} L${W},${H} L0,${H} Z`;
    const last = { x: x(closes.length - 1), y: y(closes[closes.length - 1] ?? min) };
    const ex = example ? { x: x(example.index), y: y(example.entry) } : null;
    return { line, area, last, ex };
  }, [series]);

  if (!geo) return <div className="aspect-[1000/340] w-full animate-pulse rounded-panel bg-white/[0.02]" />;
  const { line, area, last, ex } = geo;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" role="img" aria-label="SOL price, last 24 hours">
      <defs>
        <linearGradient id={`fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e9ebe9" stopOpacity="0.28" />
          <stop offset="70%" stopColor="#e9ebe9" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#e9ebe9" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="12%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id={`mask-${uid}`}>
          <rect width={W} height={H} fill={`url(#fade-${uid})`} />
        </mask>
      </defs>
      <g mask={`url(#mask-${uid})`}>
        <path d={area} fill={`url(#fill-${uid})`} />
        <path d={line} fill="none" stroke="#e9ebe9" strokeOpacity="0.1" strokeWidth="10" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={line} fill="none" stroke="#e9ebe9" strokeOpacity="0.2" strokeWidth="5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={line} fill="none" stroke="#ffffff" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </g>
      {ex ? (
        <g>
          <line x1={ex.x} x2={W} y1={ex.y} y2={ex.y} stroke="#e9ebe9" strokeOpacity="0.55" strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
          <line x1={last.x - 18} x2={last.x - 18} y1={last.y} y2={ex.y} stroke="#e9ebe9" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </g>
      ) : null}
      <circle cx={last.x} cy={last.y} r="14" fill="#e9ebe9" fillOpacity="0.15" />
      <circle cx={last.x} cy={last.y} r="5" fill="#ffffff" stroke="#e9ebe9" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {ex ? <circle cx={ex.x} cy={ex.y} r="5" fill="#07080a" stroke="#e9ebe9" strokeWidth="2" vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}
