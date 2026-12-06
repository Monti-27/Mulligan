"use client";

import type { Position } from "@mulligan/schemas";
import { Check, MulliganIcon } from "@/components/ui/icons";
import { toast } from "sonner";
import { formatWindow } from "@/components/display";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/spinner";
import { useElementSize } from "@/components/ui/use-element-size";
import { useNow } from "@/components/ui/use-now";
import { useMulliganPosition } from "@/features/positions/hooks/use-positions";
import { formatCountdown } from "@/lib/format";
import { usePositionUi } from "./position-ui-store";

const URGENT_S = 60;

/** Button outline that drains as the mulligan window runs out. Stroke uses pathLength=1. */
function DrainRing({ fraction, urgent, muted }: { fraction: number; urgent: boolean; muted: boolean }) {
  const { ref, size } = useElementSize<HTMLSpanElement>();
  const inset = 0.75;
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute inset-0">
      {size ? (
        <svg width={size.width} height={size.height} className="absolute inset-0 overflow-visible">
          <rect
            x={inset}
            y={inset}
            width={size.width - inset * 2}
            height={size.height - inset * 2}
            rx={7.25}
            fill="none"
            strokeWidth={1.5}
            className={muted ? "stroke-border-strong" : "stroke-mulligan/20"}
          />
          {!muted ? (
            <rect
              x={inset}
              y={inset}
              width={size.width - inset * 2}
              height={size.height - inset * 2}
              rx={7.25}
              fill="none"
              strokeWidth={1.5}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={`${Math.max(0, Math.min(1, fraction))} 1`}
              className={cn("stroke-mulligan transition-[stroke-dasharray] duration-1000 ease-linear", urgent && "animate-ring-pulse")}
            />
          ) : null}
        </svg>
      ) : null}
    </span>
  );
}

export function MulliganButton({ position, className, done = false }: { position: Position; className?: string; done?: boolean }) {
  const now = useNow();
  const mulligan = useMulliganPosition();
  const markRequested = usePositionUi((s) => s.markMulliganRequested);
  const base = "relative inline-flex h-8 min-w-[128px] items-center justify-center gap-1.5 rounded-control px-3.5 text-[12.5px] font-medium select-none";

  if (position.mulliganWindowSeconds === null) {
    return <span className={cn("text-[12px] text-muted", className)}>No mulligan</span>;
  }
  if (done) {
    return (
      <span className={cn(base, "bg-mulligan text-on-accent", className)}>
        <Check aria-hidden className="size-3.5" strokeWidth={3} />
        Taken back
      </span>
    );
  }
  if (position.status === "pending_open" || position.mulliganUntil === null) {
    return (
      <span className={cn(base, "text-muted hairline", className)} title="The mulligan window starts when the trade fills">
        <MulliganIcon aria-hidden className="size-3.5" />
        {formatWindow(position.mulliganWindowSeconds)}
      </span>
    );
  }
  if (position.status === "pending_mulligan") {
    return (
      <span className={cn(base, "bg-mulligan/10 text-mulligan", className)} role="status">
        <DrainRing fraction={1} urgent={false} muted={false} />
        <Spinner className="size-3.5" />
        Taking mulligan…
      </span>
    );
  }

  const remaining = now > 0 ? position.mulliganUntil - now : position.mulliganWindowSeconds;
  const expired = remaining <= 0;
  const fraction = remaining / position.mulliganWindowSeconds;
  const blocked = position.status !== "open";

  const onClick = () => {
    markRequested(position.address);
    mulligan.mutate({ position: position.address }, { onError: (e) => toast.error(e.message) });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={expired || blocked || mulligan.isPending}
      data-testid="mulligan-button"
      aria-label={expired ? "Mulligan expired" : `Take a mulligan, ${formatCountdown(remaining)} left`}
      className={cn(
        base,
        "transition-colors duration-150",
        expired ? "text-muted" : "bg-mulligan/10 text-mulligan hover:bg-mulligan/18 active:bg-mulligan/24 disabled:opacity-60",
        className,
      )}
    >
      <DrainRing fraction={fraction} urgent={!expired && remaining <= URGENT_S} muted={expired} />
      {mulligan.isPending ? <Spinner className="size-3.5" /> : <MulliganIcon aria-hidden className="size-3.5" strokeWidth={2.25} />}
      {expired ? (
        "Mulligan expired"
      ) : (
        <>
          Mulligan
          <span className="num text-mulligan/80">{formatCountdown(remaining)}</span>
        </>
      )}
    </button>
  );
}
