"use client";

import { Fragment } from "react";
import { cn } from "@/components/ui/cn";
import { TokenIcon } from "@/components/ui/token-icon";
import { windowStats } from "./window-stats";
import { useMarket } from "../hooks/use-markets";
import { usePool } from "@/features/pool/hooks/use-pool";
import { usePrice, usePriceHistory } from "@/features/price/hooks/use-price";
import { useMulliganPct } from "@/features/trade/hooks/use-live-quote";
import { formatUsd } from "@/lib/format";
import { ASSETS, DEFAULT_MARKET } from "@/lib/markets/registry";

/** Scrolling strip of live numbers, like a ticker tape. Every item is read from live data. */
export function LiveMarquee() {
  const { tick } = usePrice(DEFAULT_MARKET);
  const day = usePriceHistory(DEFAULT_MARKET, "1h");
  const { data } = useMarket(DEFAULT_MARKET);
  const pool = usePool();
  const tenMin = useMulliganPct(0);
  const hour = useMulliganPct(1);
  const stats = day.data ? windowStats(day.data.candles, tick?.price ?? null) : null;
  const items: Array<{ label: string; value: string | null; tone?: "up" | "down" | "accent" }> = [
    { label: "SOL-PERP", value: tick ? `$${tick.price.toFixed(2)}` : null },
    { label: `${stats?.hours ?? 24}h`, value: stats ? `${stats.changePct >= 0 ? "+" : "−"}${Math.abs(stats.changePct).toFixed(2)}%` : null, tone: stats && stats.changePct >= 0 ? "up" : "down" },
    { label: "Mulligan 10 min", value: tenMin !== null ? `${tenMin.toFixed(2)}%` : null, tone: "accent" },
    { label: "Mulligan 1 hour", value: hour !== null ? `${hour.toFixed(2)}%` : null, tone: "accent" },
    { label: "Volatility 1d", value: data?.market ? `${(data.market.sigmaDailyBps / 100).toFixed(2)}%` : null },
    { label: "Pool", value: pool.data ? formatUsd(pool.data.totalAssets, { compact: true }) : null },
    { label: "Markup", value: data ? `${(data.config.mulliganMarkupBps / 10_000).toFixed(1)}x fair` : null },
    { label: "Max leverage", value: data?.market ? `${data.market.maxLeverageX10 / 10}x` : null },
  ];
  const row = (
    <div className="flex shrink-0 items-center gap-10 pr-10">
      {items.map((it) => (
        <Fragment key={it.label}>
          <span className="flex items-center gap-2.5 whitespace-nowrap">
            {it.label === "SOL-PERP" ? <TokenIcon asset={ASSETS.SOL} size={18} /> : <span aria-hidden className="size-1 rounded-full bg-faint" />}
            <span className="text-[13px] text-faint">{it.label}</span>
            <span
              className={cn(
                "num text-[13px]",
                it.tone === "up" && "text-up",
                it.tone === "down" && "text-down",
                it.tone === "accent" && "text-accent",
                !it.tone && "text-text",
              )}
            >
              {it.value ?? "–"}
            </span>
          </span>
        </Fragment>
      ))}
    </div>
  );
  return (
    <div className="relative overflow-hidden py-3 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]" aria-label="Live market numbers">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
        {row}
        <div aria-hidden className="flex">
          {row}
        </div>
      </div>
    </div>
  );
}
