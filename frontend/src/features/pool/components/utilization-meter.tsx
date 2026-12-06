"use client";

import type { Pool } from "@mulligan/schemas";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBps, formatUsd } from "@/lib/format";

/** Reserved vs the utilization cap. The cap is what blocks new trades and LP withdrawals. */
export function UtilizationMeter({ pool }: { pool: Pool | undefined }) {
  const used = pool ? pool.utilizationBps / 100 : 0;
  const cap = pool ? pool.maxUtilizationBps / 100 : 0;
  const nearCap = pool ? pool.utilizationBps >= pool.maxUtilizationBps * 0.9 : false;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Utilization</CardTitle>
        {pool ? (
          <span className="num text-[13px]">
            {formatBps(pool.utilizationBps)} <span className="text-muted">of {formatBps(pool.maxUtilizationBps)} cap</span>
          </span>
        ) : (
          <Skeleton className="h-4 w-32" />
        )}
      </CardHeader>
      <div className="px-4 pb-4">
        <div
          role="meter"
          aria-label="Pool utilization"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={used}
          className="relative h-2.5 overflow-hidden rounded-full bg-surface-2"
        >
          <div className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-500", nearCap ? "bg-down" : "bg-text")} style={{ width: `${used}%` }} />
          {pool ? <div aria-hidden className="absolute inset-y-0 w-px bg-muted" style={{ left: `${cap}%` }} /> : null}
        </div>
        <div className="relative mt-2 h-4 text-[11px] text-muted">
          <span className="num absolute left-0">0%</span>
          {pool ? (
            <span className="num absolute -translate-x-1/2 text-text" style={{ left: `${cap}%` }}>
              Cap
            </span>
          ) : null}
          <span className="num absolute right-0">100%</span>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
          {[
            ["Reserved for payouts", pool?.reserved],
            ["Collateral locked", pool?.collateralLocked],
            ["Pending escrow", pool?.escrow],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dt className="text-[11.5px] text-muted">{label}</dt>
              <dd className="num text-[13px]">{value ? formatUsd(value) : <Skeleton className="h-4 w-20" />}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
