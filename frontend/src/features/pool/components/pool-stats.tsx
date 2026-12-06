"use client";

import type { Pool } from "@mulligan/schemas";
import type { ReactNode } from "react";
import { minus } from "@/components/display";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsd } from "@/lib/format";

function Tile({ label, value, hint, tone }: { label: string; value: ReactNode; hint: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-2 bg-bg px-4 py-5 lg:px-6">
      <span className="text-[12px] text-muted">{label}</span>
      <span className={cn("num flex h-8 items-center text-[24px] leading-none font-medium tracking-[-0.03em]", tone)}>{value}</span>
      <span className="text-[12px] text-faint">{hint}</span>
    </div>
  );
}

export function PoolStats({ pool }: { pool: Pool | undefined }) {
  const v = (node: (p: Pool) => ReactNode) => (pool ? node(pool) : <Skeleton className="h-6 w-32" />);
  const net = pool ? BigInt(pool.premiumsEarned) - BigInt(pool.refundsPaid) : 0n;
  return (
    <div className="grid grid-cols-2 gap-px border-b border-border bg-border lg:grid-cols-4">
      <Tile label="Total value locked" value={v((p) => formatUsd(p.totalAssets))} hint="LP-owned USDC in the vault" />
      <Tile label="Mulligan premiums in" value={v((p) => formatUsd(p.premiumsEarned))} hint="Paid by traders up front" />
      <Tile label="Refunds out" value={v((p) => formatUsd(p.refundsPaid))} hint="Losses handed back on a mulligan" />
      <Tile
        label="Net from mulligans"
        value={v(() => minus(formatUsd(net, { signed: true })))}
        hint={pool ? `Plus ${formatUsd(pool.feesEarned, { compact: true })} in trading fees` : "Premiums minus refunds"}
        tone={net >= 0n ? "text-up" : "text-down"}
      />
    </div>
  );
}
