"use client";

import type { Position } from "@mulligan/schemas";
import { formatWindow } from "@/components/display";
import { Check } from "@/components/ui/icons";
import { useNow } from "@/components/ui/use-now";
import { formatCountdown } from "@/lib/format";

const dash = <span className="num text-[13px] text-faint">–</span>;

/** The mulligan column: how much of the window is left, as a countdown over a draining track. */
export function MulliganWindow({ position, taken = false }: { position: Position; taken?: boolean }) {
  const now = useNow();
  const total = position.mulliganWindowSeconds;
  if (total === null) return dash;
  if (taken) {
    return (
      <span className="flex items-center gap-1.5 text-[12.5px] text-text">
        <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
        Taken
      </span>
    );
  }
  if (position.status === "pending_open" || position.mulliganUntil === null) {
    return (
      <span className="flex flex-col leading-tight">
        <span className="num text-[13px] text-muted">{formatWindow(total)}</span>
        <span className="text-[11.5px] text-faint">Starts at fill</span>
      </span>
    );
  }
  const remaining = now > 0 ? Math.max(0, position.mulliganUntil - now) : total;
  if (remaining <= 0) return <span className="text-[12.5px] text-faint">Expired</span>;
  return (
    <span className="flex w-16 flex-col gap-1.5" role="timer" aria-label={`Mulligan window, ${formatCountdown(remaining)} left`}>
      <span className="num text-[13px] leading-none text-text">{formatCountdown(remaining)}</span>
      <span aria-hidden className="h-[2px] overflow-hidden rounded-full bg-white/[0.12]">
        <span className="block h-full origin-left bg-text transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${Math.min(1, remaining / total)})` }} />
      </span>
    </span>
  );
}
