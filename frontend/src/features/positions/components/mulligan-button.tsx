"use client";

import type { Position } from "@mulligan/schemas";
import { toast } from "sonner";
import { cn } from "@/components/ui/cn";
import { MulliganIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { useNow } from "@/components/ui/use-now";
import { useMulliganPosition } from "@/features/positions/hooks/use-positions";
import { formatCountdown } from "@/lib/format";
import { usePositionUi } from "./position-ui-store";

/**
 * Takes the mulligan on an open position. Renders nothing when there is no mulligan to take
 * (none bought, not filled yet, or the window has run out); the window column says which.
 */
export function MulliganButton({ position, className }: { position: Position; className?: string }) {
  const now = useNow();
  const mulligan = useMulliganPosition();
  const markRequested = usePositionUi((s) => s.markMulliganRequested);
  const base = "inline-flex h-7 items-center justify-center gap-1.5 rounded-chip px-2.5 text-[12px] font-medium whitespace-nowrap select-none";

  if (position.mulliganWindowSeconds === null || position.mulliganUntil === null || position.status === "pending_open") return null;
  if (position.status === "pending_mulligan") {
    return (
      <span className={cn(base, "bg-white/[0.08] text-text", className)} role="status">
        <Spinner className="size-3" />
        Taking
      </span>
    );
  }
  const remaining = now > 0 ? position.mulliganUntil - now : position.mulliganWindowSeconds;
  if (remaining <= 0) return null;

  return (
    <button
      type="button"
      onClick={() => {
        markRequested(position.address);
        mulligan.mutate({ position: position.address }, { onError: (e) => toast.error(e.message) });
      }}
      disabled={position.status !== "open" || mulligan.isPending}
      data-testid="mulligan-button"
      aria-label={`Take a mulligan, ${formatCountdown(remaining)} left`}
      className={cn(base, "bg-text text-bg transition-colors duration-150 hover:bg-white disabled:opacity-50", className)}
    >
      {mulligan.isPending ? <Spinner className="size-3" /> : <MulliganIcon aria-hidden className="size-3.5" strokeWidth={2.25} />}
      Mulligan
    </button>
  );
}
