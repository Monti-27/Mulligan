import type { IChartApi, IRange, ISeriesApi, SeriesType } from "lightweight-charts";
import type { Candle } from "@mulligan/schemas";
import { tradeBars } from "./rewind-geometry";

const ZOOM_IN_MS = 420;
const ZOOM_OUT_MS = 480;

/**
 * The mulligan replay, in seconds from the moment the camera has settled on the trade. The chart
 * overlay and the position row both read these so the numbers change together.
 */
export const REPLAY = {
  /** Camera move onto the trade, before anything else happens. */
  leadS: ZOOM_IN_MS / 1000,
  /** The trade's path is drawn from entry to the mulligan fill. */
  drawS: 0.8,
  /** The refund lands: the loss area clears and the numbers settle. */
  refundAtS: 1.3,
  refundS: 0.6,
  /** The settled picture stays readable until here, then fades. */
  fadeAtS: 4.9,
  totalS: 5.3,
} as const;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a: IRange<number>, b: IRange<number>, t: number): IRange<number> => ({
  from: a.from + (b.from - a.from) * t,
  to: a.to + (b.to - a.to) * t,
});

function tween(ms: number, frame: (t: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      frame(ease(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

/**
 * Moves the camera onto the trade: its bars with room either side, and every price it touched
 * between the entry and the mulligan fill, so the move reads even when the price barely changed.
 * Resolves with a function that flies back, or null when the trade is not on the chart.
 */
export async function focusOnTrade(args: {
  chart: IChartApi;
  series: ISeriesApi<SeriesType>;
  bars: Candle[];
  openedAt: number;
  closedAt: number;
  entry: number;
  exit: number;
  instant?: boolean;
}): Promise<(() => Promise<void>) | null> {
  const { chart, series, bars, openedAt, closedAt, entry, exit } = args;
  const ts = chart.timeScale();
  const ps = series.priceScale();
  const fromL = ts.getVisibleLogicalRange();
  const fromP = ps.getVisibleRange();
  const span = tradeBars(bars, openedAt, closedAt);
  if (!fromL || !fromP || !span) return null;

  const pad = Math.max(3.5, (span.to - span.from) * 0.5);
  const toL = { from: span.from - pad, to: span.to + pad };
  let lo = Math.min(entry, exit);
  let hi = Math.max(entry, exit);
  for (let i = span.from; i < span.to; i++) {
    lo = Math.min(lo, bars[i]!.close);
    hi = Math.max(hi, bars[i]!.close);
  }
  const margin = Math.max((hi - lo) * 0.9, entry * 0.0008);
  const toP = { from: lo - margin, to: hi + margin };
  const startL = { from: fromL.from, to: fromL.to };
  const startP = { from: fromP.from, to: fromP.to };

  ps.setAutoScale(false);
  const move = (a: IRange<number>, b: IRange<number>, pa: IRange<number>, pb: IRange<number>) => (t: number) => {
    ts.setVisibleLogicalRange(lerp(a, b, t));
    ps.setVisibleRange(lerp(pa, pb, t));
  };
  if (args.instant) move(startL, toL, startP, toP)(1);
  else await tween(ZOOM_IN_MS, move(startL, toL, startP, toP));
  return async () => {
    if (args.instant) move(toL, startL, toP, startP)(1);
    else await tween(ZOOM_OUT_MS, move(toL, startL, toP, startP));
    ps.setAutoScale(true);
  };
}
