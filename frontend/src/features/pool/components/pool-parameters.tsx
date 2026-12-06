"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { formatBps } from "@/lib/format";

/** The rules the pool runs on, read from the live config (nothing here is typed in by hand). */
export function PoolParameters() {
  const { data } = useMarkets();
  const config = data?.config;
  const market = data?.markets[0];
  const items: Array<[string, string | null, string]> = [
    ["Mulligan markup", config ? `${(config.mulliganMarkupBps / 10_000).toFixed(2)}x` : null, "over the fair price of the refund"],
    ["Protocol share", config ? formatBps(config.protocolShareBps) : null, "of fees and premiums"],
    ["Trading fee", config ? `${formatBps(config.openFeeBps)} + ${formatBps(config.closeFeeBps)}` : null, "open + close, of size"],
    ["Max open interest", market ? formatBps(market.maxOiBps) : null, "of pool assets, per side"],
    ["Max profit", market ? formatBps(market.maxProfitBps) : null, "of size per position"],
  ];
  return (
    <div className="grid grid-cols-2 gap-px border-b border-border bg-border md:grid-cols-5">
      {items.map(([label, value, hint]) => (
        <div key={label} className="flex flex-col gap-1.5 bg-bg px-4 py-4 lg:px-6">
          <span className="text-[12px] text-muted">{label}</span>
          {value === null ? <Skeleton className="h-5 w-14" /> : <span className="num text-[15px] leading-5">{value}</span>}
          <span className="text-[11.5px] text-faint">{hint}</span>
        </div>
      ))}
    </div>
  );
}
