"use client";

import type { Side } from "@mulligan/schemas";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/features/account/hooks/use-account";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useSession } from "@/lib/session/use-session";
import { TicketForm } from "./ticket-form";

/** Same boxes as the form: side toggle, amount, quick sizes, leverage, mulligan chips, summary, button. */
function TicketSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-5" aria-busy>
      <Skeleton className="h-10 w-full rounded-control" />
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-11 w-full rounded-control" />
      <div className="grid grid-cols-4 gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-7" />
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-2 flex-1" />
        <Skeleton className="h-8 w-12 rounded-control" />
      </div>
      <Skeleton className="h-3 w-16" />
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-11 rounded-control" />
        ))}
      </div>
      <div className="flex flex-col gap-2.5 border-t border-border pt-4">
        {["w-16", "w-10", "w-14", "w-14", "w-12"].map((w, i) => (
          <div key={i} className="flex items-center justify-between">
            <Skeleton className={`h-3 ${w}`} />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
      <Skeleton className="h-12 w-full rounded-control" />
    </div>
  );
}

/** Market-order ticket. Loads the market's live limits, then renders the form. */
export function OrderTicket({ symbol, initialSide, onSubmitted, className }: { symbol: string; initialSide?: Side; onSubmitted?: () => void; className?: string }) {
  const { data, isPending } = useMarket(symbol);
  const { wallet } = useSession();
  const user = useUser(wallet);
  const market = data?.market;
  return (
    <div className={cn("flex flex-col", className)}>
      {isPending ? (
        <TicketSkeleton />
      ) : !market || !data ? (
        <p className="p-6 text-center text-muted">This market is not available.</p>
      ) : (
        <TicketForm
          key={`${market.symbol}-${initialSide ?? "long"}`}
          market={market}
          config={data.config}
          balance={user.data ? BigInt(user.data.usdcBalance) : null}
          balanceLoading={wallet !== null && user.isPending}
          initialSide={initialSide ?? "long"}
          onSubmitted={onSubmitted}
        />
      )}
    </div>
  );
}

export function OrderTicketCard({ symbol, className }: { symbol: string; className?: string }) {
  return (
    <Card className={cn("flex flex-col rounded-card bg-surface", className)}>
      <OrderTicket symbol={symbol} />
    </Card>
  );
}
