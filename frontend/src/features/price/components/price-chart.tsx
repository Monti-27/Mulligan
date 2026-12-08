"use client";

import { ChartCandlestick, ChartLine, Maximize, Minimize } from "@/components/ui/icons";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { LiveDot } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { usePositionUi } from "@/features/positions/components/position-ui-store";
import { usePrice, usePriceHistory } from "@/features/price/hooks/use-price";
import type { Resolution } from "@/lib/data/source";
import { isLiveMode } from "@/lib/env";
import { marketMeta } from "@/lib/markets/registry";
import type { ChartKind } from "./chart-canvas";
import { CandleHistory } from "./candle-history";
import { MarketBar } from "@/features/markets/components/market-bar";
import { useChartFocus } from "./use-chart-focus";

const ChartCanvas = dynamic(() => import("./chart-canvas"), {
  ssr: false,
  loading: () => <ChartSkeleton />,
});

/** Chart-shaped placeholder: plot area, price axis on the right, time axis underneath. */
function ChartSkeleton() {
  return (
    <div className="absolute inset-0 grid grid-cols-[minmax(0,1fr)_56px] grid-rows-[minmax(0,1fr)_28px]" aria-busy>
      <div className="relative m-3 mb-0">
        <Skeleton className="size-full rounded-control" />
      </div>
      <div className="flex flex-col justify-between py-5 pr-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-2.5 w-9" />
        ))}
      </div>
      <div className="col-span-2 flex items-center justify-between px-8">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="h-2.5 w-9" />
        ))}
      </div>
    </div>
  );
}

const RESOLUTIONS: { value: Resolution; seconds: number }[] = [
  { value: "1m", seconds: 60 },
  { value: "5m", seconds: 300 },
  { value: "15m", seconds: 900 },
  { value: "1h", seconds: 3600 },
];

export function PriceChart({ symbol }: { symbol: string }) {
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    function restore(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('dialog[open], [role="dialog"][data-state="open"], [role="menu"]')) return;
      setExpanded(false);
      expandButton.current?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", restore);
    return () => window.removeEventListener("keydown", restore);
  }, [expanded]);

  const [resolution, setResolution] = useState<Resolution>("5m");
  const [kind, setKind] = useState<ChartKind>("candles");
  const stepS = RESOLUTIONS.find((r) => r.value === resolution)?.seconds ?? 60;
  const history = usePriceHistory(symbol, resolution, stepS * 1000);
  const { tick } = usePrice(symbol);
  const focus = useChartFocus(symbol);
  const moments = usePositionUi((s) => s.moments);
  const latest = Object.values(moments)
    .filter((m) => m.symbol === symbol)
    .sort((a, b) => b.id - a.id)[0];
  const candles = history.data?.candles;
  const newest = candles?.at(-1);
  const closed = newest && tick && newest.time + stepS <= tick.publishTime ? candles : candles?.slice(0, -1);
  const last = closed?.at(-1);
  const meta = marketMeta(symbol);
  const precision = meta?.priceDecimals ?? 2;
  const source = isLiveMode ? "Pyth oracle" : meta ? `Coinbase ${meta.referenceFeed.product}` : "Reference feed";
  const toggle = (active: boolean) =>
    cn("grid size-7 place-items-center rounded-chip text-muted transition-colors hover:text-text", active && "bg-white/[0.07] text-text");

  return (
    <>
      <section className="terminal-panel exchange-chart" aria-label="Price chart" data-expanded={expanded}>
        <MarketBar symbol={symbol} />
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          <div role="group" aria-label="Resolution" className="flex items-center gap-0.5">
            {RESOLUTIONS.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={resolution === r.value}
                onClick={() => setResolution(r.value)}
                className={cn("h-7 rounded-chip px-2.5 text-[12px] font-medium text-muted transition-colors hover:text-text", resolution === r.value && "bg-white/[0.07] text-text")}
              >
                {r.value}
              </button>
            ))}
          </div>
          <span className="mr-2 ml-auto flex items-center gap-2 text-[11.5px] text-faint max-sm:hidden">
            <LiveDot /> {source}
          </span>
          <div role="group" aria-label="Chart type" className="ml-auto flex items-center gap-0.5 sm:ml-0">
            <button type="button" aria-pressed={kind === "area"} aria-label="Line chart" onClick={() => setKind("area")} className={toggle(kind === "area")}>
              <ChartLine aria-hidden className="size-4" />
            </button>
            <button type="button" aria-pressed={kind === "candles"} aria-label="Candlestick chart" onClick={() => setKind("candles")} className={toggle(kind === "candles")}>
              <ChartCandlestick aria-hidden className="size-4" />
            </button>
          </div>
          <button type="button" ref={expandButton} aria-label={expanded ? "Restore chart layout" : "Expand chart"} title={expanded ? "Restore chart layout" : "Expand chart"}
            aria-pressed={expanded} onClick={() => setExpanded(!expanded)} className={toggle(expanded)}>
            {expanded ? <Minimize aria-hidden className="size-4" /> : <Maximize aria-hidden className="size-4" />}
          </button>
        </div>
        <div className="flex min-h-8 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap px-3 text-[12px] text-muted">
          <span className="font-semibold text-text">Last close · {resolution}</span>
          {last && (["open", "high", "low", "close"] as const).map((field) => (
            <span key={field} className="num" title={field}>{field[0]?.toUpperCase()} <span className={last.close >= last.open ? "text-up" : "text-down"}>{last[field].toFixed(precision)}</span></span>
          ))}
        </div>
        <div className="relative min-h-0 flex-1">
          {history.data ? (
            <div className="absolute inset-0 animate-fade-in">
              <ChartCanvas key={symbol} precision={precision} candles={history.data.candles} stepS={stepS} tick={tick} kind={kind} focus={focus} moment={latest ?? null} />
            </div>
          ) : history.isError ? (
            <div className="grid h-full place-items-center text-[13px] text-muted">Price history is unavailable right now. Retrying…</div>
          ) : (
            <div role="status" className="chart-loading">Loading {symbol} candles…</div>
          )}
        </div>
      </section>
      <CandleHistory precision={precision} candles={closed} resolution={resolution} failed={history.isError} />
    </>
  );
}
