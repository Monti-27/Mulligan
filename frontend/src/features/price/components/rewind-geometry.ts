import type { IChartApi, ISeriesApi, SeriesType, UTCTimestamp } from "lightweight-charts";
import type { Candle } from "@mulligan/schemas";

export interface Point {
  x: number;
  y: number;
}

export interface RewindGeometry {
  id: number;
  width: number;
  height: number;
  /** Trade path from the entry marker to the mulligan fill, in pane pixels. */
  path: Point[];
  entry: Point;
  exit: Point;
  losing: boolean;
  entryLabel: string;
}

/** Bar that contains `t`: the last bar whose time is <= t. */
export function barAt(bars: Candle[], t: number): Candle | null {
  let found: Candle | null = null;
  for (const b of bars) {
    if (b.time <= t) found = b;
    else break;
  }
  return found;
}

/**
 * Maps the position's life (entry bar to the last bar) to pane coordinates so the overlay can
 * retract the line back to the entry marker. Returns null when the entry is off-screen.
 */
export function rewindGeometry(args: {
  id: number;
  chart: IChartApi;
  series: ISeriesApi<SeriesType>;
  bars: Candle[];
  openedAt: number;
  entry: number;
  exit: number;
  losing: boolean;
  entryLabel: string;
}): RewindGeometry | null {
  const { chart, series, bars, openedAt, entry, exit } = args;
  const ts = chart.timeScale();
  const entryBar = barAt(bars, openedAt);
  const lastBar = bars[bars.length - 1];
  if (!entryBar || !lastBar) return null;
  const toX = (t: number) => ts.timeToCoordinate(t as UTCTimestamp);
  const toY = (p: number) => series.priceToCoordinate(p);
  const xEntry = toX(entryBar.time);
  const yEntry = toY(entry);
  const xExit = toX(lastBar.time);
  const yExit = toY(exit);
  if (xEntry === null || yEntry === null || xExit === null || yExit === null) return null;

  const middle: Point[] = [];
  for (const b of bars) {
    if (b.time <= entryBar.time || b.time >= lastBar.time) continue;
    const x = toX(b.time);
    const y = toY(b.close);
    if (x !== null && y !== null) middle.push({ x, y });
  }
  const pane = chart.paneSize();
  return {
    id: args.id,
    width: ts.width(),
    height: pane.height,
    path: [{ x: xEntry, y: yEntry }, ...middle, { x: xExit, y: yExit }],
    entry: { x: xEntry, y: yEntry },
    exit: { x: xExit, y: yExit },
    losing: args.losing,
    entryLabel: args.entryLabel,
  };
}

export function toSvgPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}
