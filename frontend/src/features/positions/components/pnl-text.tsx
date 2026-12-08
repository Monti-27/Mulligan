"use client";

import type { Position } from "@mulligan/schemas";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { BpsFlow, UsdFlow } from "@/components/ui/animated-number";
import { cn } from "@/components/ui/cn";
import { useUnrealizedPnl } from "@/features/positions/hooks/use-positions";
import { formatUsd } from "@/lib/format";

export function PnlValue({ pnl, roeBps, className }: { pnl: bigint; roeBps: number | null; className?: string }) {
  const tone = pnl > 0n ? "text-up" : pnl < 0n ? "text-down" : "text-text";
  return (
    <span className={cn("flex flex-col leading-tight", className)}>
      <span className={cn("num text-[13px]", tone)}><UsdFlow units={pnl} signed /></span>
      {roeBps !== null ? <span className={cn("num text-[11.5px] opacity-80", tone)}><BpsFlow bps={roeBps} signed /></span> : null}
    </span>
  );
}

/** Live unrealized P&L from the price stream. */
export function LivePnl({ position, className }: { position: Position; className?: string }) {
  const { pnl, roeBps } = useUnrealizedPnl(position);
  if (pnl === null) return <span className={cn("num text-faint", className)}>–</span>;
  return <PnlValue pnl={pnl} roeBps={roeBps} className={className} />;
}

/**
 * The mulligan moment: a loss counts up to what is left of it after the refund ($0.00 unless the
 * loss was bigger than the cap). A trade that was not losing has nothing to refund and stays put.
 */
export function PnlRefundCount({ pnl, refund, durationS, delayS = 0, className }: { pnl: bigint; refund: bigint; durationS: number; delayS?: number; className?: string }) {
  const reduced = useReducedMotion() ?? false;
  const from = Number(pnl);
  const to = pnl < 0n ? Number(pnl + refund) : from;
  const [value, setValue] = useState(from);
  const [settled, setSettled] = useState(from === to);
  useEffect(() => {
    if (from === to) return;
    const controls = animate(from, to, {
      duration: reduced ? 0.01 : durationS,
      delay: reduced ? 0 : delayS,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => setValue(v),
      onComplete: () => setSettled(true),
    });
    return () => controls.stop();
  }, [from, to, durationS, delayS, reduced]);
  const units = BigInt(Math.round(value));
  return (
    <span className={cn("flex flex-col leading-tight", className)}>
      <span className={cn("num text-[13px] transition-colors duration-300", units < 0n ? "text-down" : units > 0n ? "text-up" : "text-text")}>
        {formatUsd(units, { signed: true })}
      </span>
      <span className="text-[11.5px] text-muted">{pnl >= 0n ? "No loss to refund" : settled ? "Refunded" : "Refunding"}</span>
    </span>
  );
}
