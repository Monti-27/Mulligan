import type { IChartApi, IRange, ISeriesApi, SeriesType } from "lightweight-charts";
import type { Candle } from "@mulligan/schemas";

const ZOOM_IN_MS = 380;
const ZOOM_OUT_MS = 420;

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
 * Moves the camera onto the trade (entry bar to now, entry price to exit price) so the rewind
 * reads even when the price barely moved. Resolves with a function that flies back.
 */
export async function focusOnTrade(args: {
  chart: IChartApi;
  series: ISeriesApi<SeriesType>;
  bars: Candle[];
  openedAt: number;
  entry: number;
  exit: number;
}): Promise<(() => Promise<void>) | null> {
  const { chart, series, bars, openedAt, entry, exit } = args;
  const ts = chart.timeScale();
  const ps = series.priceScale();
  const fromL = ts.getVisibleLogicalRange();
  const fromP = ps.getVisibleRange();
  const entryIdx = bars.findLastIndex((b) => b.time <= openedAt);
  if (!fromL || !fromP || entryIdx < 0) return null;

  const lastIdx = bars.length - 1;
  const span = Math.max(lastIdx - entryIdx, 1);
  const pad = Math.max(6, span * 0.6);
  const toL = { from: entryIdx - pad, to: lastIdx + pad };
  const lo = Math.min(entry, exit);
  const hi = Math.max(entry, exit);
  const margin = Math.max((hi - lo) * 0.65, entry * 0.0005);
  const toP = { from: lo - margin, to: hi + margin };
  const startL = { from: fromL.from, to: fromL.to };
  const startP = { from: fromP.from, to: fromP.to };

  ps.setAutoScale(false);
  await tween(ZOOM_IN_MS, (t) => {
    ts.setVisibleLogicalRange(lerp(startL, toL, t));
    ps.setVisibleRange(lerp(startP, toP, t));
  });
  return async () => {
    await tween(ZOOM_OUT_MS, (t) => {
      ts.setVisibleLogicalRange(lerp(toL, startL, t));
      ps.setVisibleRange(lerp(toP, startP, t));
    });
    ps.setAutoScale(true);
  };
}

export const CAMERA_LEAD_S = ZOOM_IN_MS / 1000;
