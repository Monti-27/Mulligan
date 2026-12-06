"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useLiveQuote, worstCaseWithMulligan } from "@/features/trade/hooks/use-live-quote";
import { formatUsd } from "@/lib/format";
import { DEFAULT_MARKET } from "@/lib/markets/registry";

/** Example position sizes at 5x. Sizes are examples; every price in a column is live. */
const SIZES_USD = [100, 1_000, 10_000] as const;
const LEVERAGE_X10 = 50;
const GRID = "grid grid-cols-[minmax(170px,1.7fr)_repeat(3,minmax(84px,1fr))]";

const ROWS: Array<[label: string, note: string]> = [
  ["Mulligan, 10 minutes", "paid at open"],
  ["Mulligan, 1 hour", "paid at open"],
  ["Refund covers up to", "your collateral"],
  ["Worst case, 10 minutes", "price plus both fees"],
  ["Worst case, 1 hour", "price plus both fees"],
  ["Pays off past", "adverse move, 10 min / 1 h"],
];

function useColumn(sizeUsd: number): ReactNode[] | null {
  const collateralUsd = (sizeUsd * 10) / LEVERAGE_X10;
  const ten = useLiveQuote({ collateralUsd, leverageX10: LEVERAGE_X10, windowIndex: 0 });
  const hour = useLiveQuote({ collateralUsd, leverageX10: LEVERAGE_X10, windowIndex: 1 });
  if (!ten || !hour) return null;
  const pct = (premium: string, size: string) => (Number((BigInt(premium) * 1_000_000n) / BigInt(size)) / 10_000).toFixed(2);
  return [
    formatUsd(ten.mulliganPremium),
    formatUsd(hour.mulliganPremium),
    formatUsd(ten.mulliganCap, { decimals: 0 }),
    formatUsd(worstCaseWithMulligan(ten)),
    formatUsd(worstCaseWithMulligan(hour)),
    `${pct(ten.mulliganPremium, ten.sizeUsd)}% / ${pct(hour.mulliganPremium, hour.sizeUsd)}%`,
  ];
}

/** The live price sheet: one row per term, one column per position size, numbers right-aligned. */
export function LiveTerms() {
  const { data } = useMarket(DEFAULT_MARKET);
  const a = useColumn(SIZES_USD[0]);
  const b = useColumn(SIZES_USD[1]);
  const c = useColumn(SIZES_USD[2]);
  const cols = [a, b, c];
  const meta = [
    "5x long, SOL-PERP",
    `Volatility ${data?.market ? `${(data.market.sigmaDailyBps / 100).toFixed(2)}%` : "…"} a day`,
    `Fees ${data ? `${data.config.openFeeBps} + ${data.config.closeFeeBps} bps` : "…"}`,
  ];
  return (
    <div className="mx-auto max-w-[1040px] text-left">
      <div className="overflow-x-auto border border-border">
        <div className="min-w-[560px]">
          <div className={cn(GRID, "border-b border-border")}>
            <div className="flex flex-col justify-end gap-1 px-5 py-5 md:px-7">
              <span className="text-[13px] text-text">Position size</span>
              <span className="text-[12px] text-faint">{meta[0]}</span>
            </div>
            {SIZES_USD.map((s) => (
              <div key={s} className="flex flex-col items-end gap-1.5 border-l border-border px-5 py-5 md:px-7">
                <span className="num text-[24px] leading-none font-medium tracking-[-0.03em]">{formatUsd(BigInt(s) * 1_000_000n, { decimals: 0 })}</span>
                <Link href={`/trade/${DEFAULT_MARKET}`} className="text-[12px] text-muted underline decoration-white/20 underline-offset-4 transition-colors hover:text-text">
                  Trade this size
                </Link>
              </div>
            ))}
          </div>
          {ROWS.map(([label, note], i) => (
            <div key={label} className={cn(GRID, "h-[52px] border-b border-border last:border-b-0", (i === 2 || i === 5) && "bg-white/[0.02]")}>
              <div className="flex items-center gap-3 px-5 md:px-7">
                <span className="text-[13.5px] whitespace-nowrap text-text">{label}</span>
                <span className="truncate text-[12px] text-faint max-lg:hidden">{note}</span>
              </div>
              {cols.map((col, k) => (
                <div key={k} className="num flex items-center justify-end border-l border-border px-5 text-[14px] text-text md:px-7">
                  {col ? col[i] : <Skeleton className="h-3.5 w-14" />}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="num mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-faint">
        <span>Live</span>
        <span>{meta[1]}</span>
        <span>{meta[2]}</span>
      </p>
    </div>
  );
}
