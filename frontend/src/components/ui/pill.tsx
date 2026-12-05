import { ArrowDownRight, ArrowUpRight } from "@/components/ui/icons";
import type { ComponentProps } from "react";
import { cn } from "./cn";

const TONES = {
  neutral: "bg-white/[0.05] text-muted border-border",
  up: "bg-up/[0.1] text-up border-up/20",
  down: "bg-down/[0.1] text-down border-down/20",
  accent: "bg-accent/[0.1] text-accent border-accent/25",
} as const;

export type PillTone = keyof typeof TONES;

/** Small rounded badge for status and tags. */
export function Pill({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: PillTone }) {
  return (
    <span
      className={cn("inline-flex h-[22px] shrink-0 items-center gap-1 rounded-chip border px-2 text-[11.5px] font-medium whitespace-nowrap", TONES[tone], className)}
      {...props}
    />
  );
}

/** Signed percentage change with direction tint. `value` is a percentage, e.g. 1.24 for +1.24%. */
export function DeltaPill({ value, className, digits = 2 }: { value: number | null; className?: string; digits?: number }) {
  if (value === null || !Number.isFinite(value)) return <Pill className={className}>–</Pill>;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <Pill tone={up ? "up" : "down"} className={cn("num", className)}>
      <Icon className="size-3" strokeWidth={2.5} />
      {up ? "+" : "−"}
      {Math.abs(value).toFixed(digits)}%
    </Pill>
  );
}

/** Pulsing green dot for live data. */
export function LiveDot({ className }: { className?: string }) {
  return <span aria-hidden className={cn("inline-block size-1.5 rounded-full bg-up animate-live-dot", className)} />;
}
