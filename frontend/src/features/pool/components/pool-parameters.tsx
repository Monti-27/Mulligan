"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { formatBps } from "@/lib/format";

/** The rules the pool runs on, read from the live config (nothing here is typed in by hand). */
export function PoolParameters() {
  const { data } = useMarkets();
  const config = data?.config;
  function limitRange(field: "maxOiBps" | "maxProfitBps") {
    if (!data?.markets.length) return null;
    const limits = data.markets.map(market => market[field]);
    const min = Math.min(...limits);
    const max = Math.max(...limits);
    return min === max ? formatBps(min) : `${formatBps(min)}–${formatBps(max)}`;
  }
  const items: Array<[string, string | null, string]> = [
    ["Mulligan markup", config ? `${(config.mulliganMarkupBps / 10_000).toFixed(2)}x` : null, "over the fair price of the refund"],
    ["Protocol share", config ? formatBps(config.protocolShareBps) : null, "of fees and premiums"],
    ["Trading fee", config ? `${formatBps(config.openFeeBps)} + ${formatBps(config.closeFeeBps)}` : null, "open + close, of size"],
    ["Max open interest", limitRange("maxOiBps"), "of pool assets per side, by market"],
    ["Max profit", limitRange("maxProfitBps"), "of size per position"],
  ];
  return (
    <div className="pool-rule-list">
      {items.map(([label, value, hint]) => (
        <div key={label} className="pool-rule">
          <span className="text-[12px] text-muted">{label}</span>
          {value === null ? <Skeleton className="h-5 w-14" /> : <span className="num text-[15px] leading-5">{value}</span>}
          <span className="text-[11.5px] text-faint">{hint}</span>
        </div>
      ))}
    </div>
  );
}
