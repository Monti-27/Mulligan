"use client";

import type { Position } from "@mulligan/schemas";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useNow } from "@/components/ui/use-now";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useCancelRequest, useClosePosition } from "@/features/positions/hooks/use-positions";
import { DEFAULT_SLIPPAGE_BPS } from "@/features/trade/components/ticket-math";

/** Close for open positions; Cancel for stuck requests once the market's cancel delay passes. */
export function CloseButton({ position, className }: { position: Position; className?: string }) {
  const close = useClosePosition();
  const cancel = useCancelRequest();
  const { data } = useMarket(position.symbol);
  const now = useNow();
  const cancelAfter = data?.config.cancelAfterS;
  const pending = position.status === "pending_open" || position.status === "pending_close" || position.status === "pending_mulligan";
  const canCancel = pending && cancelAfter !== undefined && position.requestedAt !== null && now > position.requestedAt + cancelAfter;

  if (canCancel) {
    return (
      <Button
        size="xs"
        variant="outline"
        className={className}
        disabled={cancel.isPending}
        onClick={() => cancel.mutate({ position: position.address }, { onError: (e) => toast.error(e.message), onSuccess: () => toast("Request cancelled") })}
      >
        {cancel.isPending ? <Spinner className="size-3" /> : null}
        Cancel
      </Button>
    );
  }
  if (position.status === "pending_close") {
    return (
      <Button size="xs" variant="outline" className={className} disabled>
        <Spinner className="size-3" />
        Closing
      </Button>
    );
  }
  return (
    <Button
      size="xs"
      variant="outline"
      className={className}
      disabled={position.status !== "open" || close.isPending}
      onClick={() =>
        close.mutate(
          { position: position.address, slippageBps: DEFAULT_SLIPPAGE_BPS },
          { onError: (e) => toast.error(e.message), onSuccess: () => toast("Close submitted", { description: "Fills at the first price after your request." }) },
        )
      }
    >
      Close
    </Button>
  );
}
