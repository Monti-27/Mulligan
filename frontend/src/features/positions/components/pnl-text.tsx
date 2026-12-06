"use client";

import type { Position } from "@mulligan/schemas";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";
import { useUnrealizedPnl } from "@/features/positions/hooks/use-positions";
import { formatBps, formatUsd } from "@/lib/format";

export function PnlValue({ pnl, roeBps, className }: { pnl: bigint; roeBps: number | null; className?: string }) {
  const tone = pnl > 0n ? "text-up" : pnl < 0n ? "text-down" : "text-text";
  return (
    <span className={cn("flex flex-col leading-tight", className)}>
      <span className={cn("num text-[13px]", tone)}>{formatUsd(pnl, { signed: true })}</span>
      {roeBps !== null ? <span className={cn("num text-[11.5px] opacity-80", tone)}>{formatBps(roeBps, { signed: true })}</span> : null}
    </span>
  );
}

/** Live unrealized P&L from the price stream. */
export function LivePnl({ position, className }: { position: Position; className?: string }) {
  const { pnl, roeBps } = useUnrealizedPnl(position);
  if (pnl === null) return <span className={cn("num text-faint", className)}>–</span>;
  return <PnlValue pnl={pnl} roeBps={roeBps} className={className} />;
}

/** The mulligan moment: P&L counts back to $0.00. */
export function PnlCountToZero({ from, durationS, delayS = 0, className }: { from: bigint; durationS: number; delayS?: number; className?: string }) {
  const reduced = useReducedMotion() ?? false;
  const [value, setValue] = useState(Number(from));
  useEffect(() => {
    const controls = animate(Number(from), 0, {
      duration: reduced ? 0.01 : durationS,
      delay: reduced ? 0 : delayS,
      ease: [0.65, 0, 0.35, 1],
      onUpdate: (v) => setValue(v),
    });
    return () => controls.stop();
  }, [from, durationS, delayS, reduced]);
  const units = BigInt(Math.round(value));
  return (
    <span className={cn("flex flex-col leading-tight", className)}>
      <span className={cn("num text-[13px] transition-colors duration-300", units === 0n ? "text-mulligan" : units < 0n ? "text-down" : "text-up")}>
        {formatUsd(units, { signed: true })}
      </span>
      <span className="text-[11.5px] text-mulligan/80">Rewinding</span>
    </span>
  );
}
