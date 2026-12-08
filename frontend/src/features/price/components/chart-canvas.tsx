"use client";

import type { Candle, PriceTick } from "@mulligan/schemas";
import {
  AreaSeries,
  CandlestickSeries,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  LastPriceAnimationMode,
  LineStyle,
  LineType,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MulliganMoment } from "@/features/positions/components/position-ui-store";
import { priceFromE8 } from "@/lib/format";
import { alpha, chartOptions, readPalette, type ChartPalette } from "./chart-theme";
import { focusOnTrade } from "./rewind-camera";
import { barAt, rewindGeometry, type RewindGeometry } from "./rewind-geometry";
import { RewindOverlay, type ReplayFacts } from "./rewind-overlay";

/** Moments already replayed in this tab, so remounting the chart does not play them again. */
const replayed = new Set<number>();

export type ChartKind = "area" | "candles";

export interface ChartFocus {
  side: "long" | "short";
  entry: number;
  liquidation: number | null;
  openedAt: number;
  mulliganActive: boolean;
}

export interface ChartCanvasProps {
  precision: number;
  candles: Candle[];
  stepS: number;
  tick: PriceTick | null;
  kind: ChartKind;
  focus: ChartFocus | null;
  moment: MulliganMoment | null;
}

type AnySeries = ISeriesApi<"Area"> | ISeriesApi<"Candlestick">;
const ts = (t: number) => t as UTCTimestamp;

function pushBar(series: AnySeries, kind: ChartKind, bar: Candle) {
  if (kind === "area") (series as ISeriesApi<"Area">).update({ time: ts(bar.time), value: bar.close });
  else (series as ISeriesApi<"Candlestick">).update({ ...bar, time: ts(bar.time) });
}

export default function ChartCanvas({ precision, candles, stepS, tick, kind, focus, moment }: ChartCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<AnySeries | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const linesRef = useRef<IPriceLine[]>([]);
  const barsRef = useRef<Candle[]>([]);
  const paletteRef = useRef<ChartPalette | null>(null);
  const rangeKeyRef = useRef<string | null>(null);
  const [geometry, setGeometry] = useState<RewindGeometry | null>(null);
  const [seriesVersion, setSeriesVersion] = useState(0);
  const [playing, setPlaying] = useState<MulliganMoment | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; time: number; price: number } | null>(null);
  const shown = useMemo<ChartFocus | null>(
    () =>
      playing
        ? { side: playing.side, entry: priceFromE8(playing.entryPriceE8), liquidation: null, openedAt: playing.openedAt, mulliganActive: true }
        : focus,
    [playing, focus],
  );

  // Chart lifetime.
  useEffect(() => {
    if (!host.current) return;
    const palette = readPalette(host.current);
    paletteRef.current = palette;
    const chart = createChart(host.current, chartOptions(palette));
    chartRef.current = chart;
    // Real traded volume under the price, on its own scale.
    volumeRef.current = chart.addSeries(HistogramSeries, {
      priceScaleId: "volume",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.86, bottom: 0 } });
    // Hover tooltip, positioned under the crosshair point (date and price).
    chart.subscribeCrosshairMove((param) => {
      const series = seriesRef.current;
      if (!series || !param.point || param.time === undefined) return setHover(null);
      const d = param.seriesData.get(series) as { value?: number; close?: number } | undefined;
      const price = d?.value ?? d?.close;
      if (price === undefined) return setHover(null);
      const y = series.priceToCoordinate(price);
      setHover({ x: param.point.x, y: y ?? param.point.y, time: Number(param.time), price });
    });
    return () => {
      chart.remove();
      chartRef.current = null;
      volumeRef.current = null;
      seriesRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Series per chart kind.
  useEffect(() => {
    const chart = chartRef.current;
    const p = paletteRef.current;
    if (!chart || !p) return;
    const priceFormat = { type: "price" as const, precision, minMove: 10 ** -precision };
    const series: AnySeries =
      kind === "area"
        ? chart.addSeries(AreaSeries, {
            lineColor: p.text,
            lineWidth: 2,
            lineType: LineType.Curved,
            topColor: alpha(p.text, 0.10),
            bottomColor: alpha(p.text, 0),
            crosshairMarkerBackgroundColor: "#ffffff",
            crosshairMarkerBorderColor: p.text,
            crosshairMarkerBorderWidth: 3,
            crosshairMarkerRadius: 6,
            priceLineColor: p.text,
            priceLineStyle: LineStyle.Dashed,
            lastPriceAnimation: LastPriceAnimationMode.OnDataUpdate,
            priceFormat,
          })
        : chart.addSeries(CandlestickSeries, {
            upColor: p.up,
            downColor: p.down,
            wickUpColor: p.up,
            wickDownColor: p.down,
            borderVisible: false,
            priceLineColor: p.up,
            priceLineStyle: LineStyle.Dashed,
            priceFormat,
          });
    seriesRef.current = series;
    markersRef.current = createSeriesMarkers(series, []);
    linesRef.current = [];
    const raf = requestAnimationFrame(() => setSeriesVersion((v) => v + 1));
    return () => {
      cancelAnimationFrame(raf);
      // The chart effect may already have removed the whole chart (unmount order).
      if (chartRef.current === chart) chart.removeSeries(series);
      seriesRef.current = null;
      markersRef.current = null;
    };
  }, [kind, precision]);

  // History.
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;
    barsRef.current = candles.map((c) => ({ ...c }));
    const p = paletteRef.current;
    if (volumeRef.current && p) {
      volumeRef.current.setData(
        candles.map((c) => ({ time: ts(c.time), value: c.volume ?? 0, color: alpha(c.close >= c.open ? p.up : p.down, 0.28) })),
      );
    }
    if (kind === "area") (series as ISeriesApi<"Area">).setData(candles.map((c) => ({ time: ts(c.time), value: c.close })));
    else (series as ISeriesApi<"Candlestick">).setData(candles.map((c) => ({ ...c, time: ts(c.time) })));
    const rangeKey = `${stepS}:${seriesVersion}`;
    if (rangeKeyRef.current !== rangeKey && candles.length > 0) {
      rangeKeyRef.current = rangeKey;
      const n = candles.length;
      const visibleBars = Math.min(110, Math.max(30, Math.floor(chart.timeScale().width() / 8)));
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - visibleBars), to: n + 6 });
    }
  }, [candles, kind, stepS, seriesVersion]);

  // Live ticks extend the last bar or open a new one.
  useEffect(() => {
    const series = seriesRef.current;
    const last = barsRef.current[barsRef.current.length - 1];
    if (!series || !tick || !last || tick.publishTime < last.time) return;
    const p = tick.price;
    let bar: Candle;
    if (tick.publishTime >= last.time + stepS) {
      const time = last.time + stepS * Math.floor((tick.publishTime - last.time) / stepS);
      bar = { time, open: last.close, high: p, low: p, close: p };
      barsRef.current.push(bar);
    } else {
      bar = { ...last, high: Math.max(last.high, p), low: Math.min(last.low, p), close: p };
      barsRef.current[barsRef.current.length - 1] = bar;
    }
    pushBar(series, kind, bar);
  }, [tick, stepS, kind]);

  // Entry and liquidation lines plus the entry marker (the mulliganed trade while its moment plays).
  useEffect(() => {
    const series = seriesRef.current;
    const p = paletteRef.current;
    if (!series || !p) return;
    for (const l of linesRef.current) series.removePriceLine(l);
    linesRef.current = [];
    markersRef.current?.setMarkers([]);
    if (!shown || playing) return;
    const entryColor = shown.mulliganActive ? p.mulligan : p.muted;
    linesRef.current.push(
      series.createPriceLine({ price: shown.entry, color: entryColor, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: shown.mulliganActive ? "Entry · mulligan" : "Entry" }),
    );
    if (shown.liquidation !== null) {
      linesRef.current.push(series.createPriceLine({ price: shown.liquidation, color: p.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Liq." }));
    }
    const bar = barAt(barsRef.current, shown.openedAt);
    if (bar) {
      markersRef.current?.setMarkers([
        { time: ts(bar.time), position: "atPriceMiddle", price: shown.entry, shape: "circle", color: shown.side === "long" ? p.up : p.down, size: 1 },
      ]);
    }
  }, [shown, playing, seriesVersion, candles]);

  // Mulligan moment: move the camera onto the trade, measure it, then play the replay over it.
  const reduced = useReducedMotion() ?? false;
  const restoreRef = useRef<(() => Promise<void>) | null>(null);
  const stepRef = useRef(stepS);
  useEffect(() => {
    stepRef.current = stepS;
  }, [stepS]);
  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!moment || !chart || !series || replayed.has(moment.id)) return;
    let cancelled = false;
    const entry = priceFromE8(moment.entryPriceE8);
    const exit = priceFromE8(moment.exitPriceE8);
    const measure = () => {
      const s = seriesRef.current;
      if (cancelled || !s) return;
      setGeometry(
        rewindGeometry({ id: moment.id, chart, series: s, bars: barsRef.current, stepS: stepRef.current, openedAt: moment.openedAt, closedAt: moment.closedAt, entry, exit }),
      );
    };
    const timeScale = chart.timeScale();
    let watching = false;
    void (async () => {
      await new Promise((r) => requestAnimationFrame(r));
      if (cancelled) return;
      replayed.add(moment.id);
      setPlaying(moment);
      restoreRef.current = await focusOnTrade({ chart, series, bars: barsRef.current, openedAt: moment.openedAt, closedAt: moment.closedAt, entry, exit, instant: reduced });
      if (cancelled) return;
      requestAnimationFrame(() => {
        if (cancelled) return;
        measure();
        // A new bar or a resize moves the trade on screen while the replay holds; follow it.
        watching = true;
        timeScale.subscribeVisibleLogicalRangeChange(measure);
        timeScale.subscribeSizeChange(measure);
      });
    })();
    return () => {
      cancelled = true;
      if (watching) {
        timeScale.unsubscribeVisibleLogicalRangeChange(measure);
        timeScale.unsubscribeSizeChange(measure);
      }
    };
  }, [moment, reduced]);

  const clear = useCallback(() => {
    setGeometry(null);
    setPlaying(null);
    const restore = restoreRef.current;
    restoreRef.current = null;
    if (restore) void restore();
  }, []);
  // When the trade cannot be placed (its entry is older than the loaded bars), skip the replay.
  useEffect(() => {
    if (!playing || geometry) return;
    const t = setTimeout(clear, 1200);
    return () => clearTimeout(t);
  }, [playing, geometry, clear]);

  const facts = useMemo<ReplayFacts | null>(
    () =>
      playing
        ? {
            side: playing.side,
            pnl: BigInt(playing.pnl),
            refund: BigInt(playing.refund),
            entryLabel: priceFromE8(playing.entryPriceE8).toFixed(precision),
            exitLabel: priceFromE8(playing.exitPriceE8).toFixed(precision),
          }
        : null,
    [playing, precision],
  );

  return (
    <div className="relative h-full w-full">
      <div ref={host} className="absolute inset-0" />
      {hover && !geometry ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-control bg-surface-3 px-3 py-2 text-center shadow-xl shadow-black/50 hairline"
          style={{ left: hover.x, top: hover.y + 16 }}
        >
          <div className="text-[11px] text-faint">
            {new Date(hover.time * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </div>
          <div className="num text-[14px] font-medium">${hover.price.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision })}</div>
        </div>
      ) : null}
      {geometry && facts ? <RewindOverlay key={geometry.id} geometry={geometry} facts={facts} onDone={clear} /> : null}
    </div>
  );
}
