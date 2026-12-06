"use client";

import type { ReactNode } from "react";
import { MulliganIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { isLiveMode } from "@/lib/env";
import { formatUsd } from "@/lib/format";
import { FaucetButton } from "@/features/account/components/faucet-button";
import { useSession } from "@/lib/session/use-session";

export function EmptyState({ title, body, action }: { title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-5 py-4 text-center lg:flex-row lg:gap-3 lg:text-left">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-control bg-white/[0.04] text-faint hairline">
        <MulliganIcon className="size-4.5" />
      </span>
      <div>
        <p className="text-[14px] font-medium tracking-[-0.01em] text-text">{title}</p>
        <p className="max-w-md text-[12.5px] leading-relaxed text-muted">{body}</p>
      </div>
      {action ? <div className="mt-1 lg:mt-0">{action}</div> : null}
    </div>
  );
}

/** Empty "Positions" tab: points signed-out users to sign in and broke users to the faucet. */
export function PositionsEmpty({ balance }: { balance: bigint | null }) {
  const { authenticated, login } = useSession();
  const { data } = useMarkets();
  const grant = data ? formatUsd(data.config.faucetAmount, { decimals: 0 }) : null;
  if (!authenticated) {
    return (
      <EmptyState
        title={isLiveMode ? "Sign in to see your positions" : "Trade live SOL prices on paper"}
        body={
          isLiveMode
            ? "Every trade can carry a mulligan. Sign in with Google, email or a wallet to start."
            : `Start with ${grant ?? "a balance of"} test USDC and trade at Coinbase prices.`
        }
        action={
          <Button variant="primary" size="sm" onClick={login}>
            {isLiveMode ? "Sign in" : "Start paper trading"}
          </Button>
        }
      />
    );
  }
  if (balance === 0n) {
    return (
      <EmptyState
        title="No open positions"
        body="Grab some test USDC, then place your first trade with a mulligan."
        action={<FaucetButton variant="primary" />}
      />
    );
  }
  return <EmptyState title="No open positions" body="Open a trade to track its P&L and protection window here." />;
}
