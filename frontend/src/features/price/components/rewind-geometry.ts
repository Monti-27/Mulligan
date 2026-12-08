import type { IChartApi, ISeriesApi, Logical, SeriesType } from "lightweight-charts";
import type { Candle } from "@mulligan/schemas";

export interface Point {
  x: number;
  y: number;
}

/** How the mulligan settled, which decides what the replay says. */
export type ReplayOutcome = "refunded" | "capped" | "profit" | "flat";

export function replayOutcome(pnl: bigint, refund: bigint): ReplayOutcome {
  if (pnl > 0n) return "profit";
  if (pnl === 0n) return "flat";
  return refund >= -pnl ? "refunded" : "capped";
}

export interface RewindGeometry {
  id: number;
  width: number;
  height: number;
  /** Price path of the trade from its entry fill to the mulligan fill, in pane pixels. */
  path: Point[];
  entry: Point;
  exit: Point;
}

/** The trade has to read as a span even when it lived for seconds inside one bar. */
const MIN_SPAN_PX = 84;
const EDGE_PX = 10;

/** Index of the bar that contains `t`: the last bar whose time is <= t. -1 when `t` is before all bars. */
export function barIndexAt(bars: Candle[], t: number): number {
  let found = -1;
  for (let i = 0; i < bars.length; i++) {
    if (bars[i]!.time <= t) found = i;
    else break;
  }
  return found;
}

export function barAt(bars: Candle[], t: number): Candle | null {
  return bars[barIndexAt(bars, t)] ?? null;
}

/** Bars the trade touched: from the entry bar to the bar of the mulligan fill. */
export function tradeBars(bars: Candle[], openedAt: number, closedAt: number): { from: number; to: number } | null {
  const from = barIndexAt(bars, openedAt);
  if (from < 0) return null;
  return { from, to: Math.max(from, barIndexAt(bars, Math.max(closedAt, openedAt))) };
}

/**
 * Maps the trade (entry fill to mulligan fill) to pane coordinates. Times inside a bar are placed
 * across that bar's width, so a trade shorter than one bar still has a left and a right edge.
 * Returns null when the trade cannot be placed on the visible chart.
 */
export function rewindGeometry(args: {
  id: number;
  chart: IChartApi;
  series: ISeriesApi<SeriesType>;
  bars: Candle[];
  stepS: number;
  openedAt: number;
  closedAt: number;
  entry: number;
  exit: number;
}): RewindGeometry | null {
  const { chart, series, bars, stepS, openedAt, entry, exit } = args;
  const span = tradeBars(bars, openedAt, args.closedAt);
  if (!span) return null;
  const closedAt = Math.max(args.closedAt, openedAt);
  const ts = chart.timeScale();
  // The time scale only converts whole bar indexes, so positions inside a bar are interpolated.
  const center = (index: number) => ts.logicalToCoordinate(index as Logical);
  const xOf = (logical: number) => {
    const base = Math.floor(logical);
    const a = center(base);
    const b = center(base + 1);
    return a === null || b === null ? null : a + (b - a) * (logical - base);
  };
  const xAt = (index: number, t: number) => xOf(index - 0.5 + Math.min(1, Math.max(0, (t - bars[index]!.time) / stepS)));
  const yEntry = series.priceToCoordinate(entry);
  const yExit = series.priceToCoordinate(exit);
  let xEntry: number | null = xAt(span.from, openedAt);
  let xExit: number | null = xAt(span.to, closedAt);
  if (xEntry === null || xExit === null || yEntry === null || yExit === null) return null;

  const width = ts.width();
  const middle: Point[] = [];
  for (let i = span.from; i < span.to; i++) {
    // A bar's close is the price at its right edge.
    const x = xOf(i + 0.5);
    const y = series.priceToCoordinate(bars[i]!.close);
    if (x !== null && y !== null && x > xEntry + 2 && x < xExit - 2) middle.push({ x, y });
  }
  if (xExit - xEntry < MIN_SPAN_PX) {
    const mid = (xEntry + xExit) / 2;
    xEntry = Math.min(Math.max(mid - MIN_SPAN_PX / 2, EDGE_PX), Math.max(EDGE_PX, width - EDGE_PX - MIN_SPAN_PX));
    xExit = xEntry + MIN_SPAN_PX;
    middle.length = 0;
  }
  return {
    id: args.id,
    width,
    height: chart.paneSize().height,
    path: [{ x: xEntry, y: yEntry }, ...middle, { x: xExit, y: yExit }],
    entry: { x: xEntry, y: yEntry },
    exit: { x: xExit, y: yExit },
  };
}

export function toSvgPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}
