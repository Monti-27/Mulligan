"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/ui/token-icon";
import { ASSETS } from "@/lib/markets/registry";
import { AnimatedUsd } from "@/components/ui/animated-number";
import { usdFromBase } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { useUser } from "../hooks/use-account";

export function BalanceChip() {
  const { wallet } = useSession();
  const { data, isPending } = useUser(wallet);
  if (!wallet) return null;
  return (
    <div className="hidden h-9 items-center gap-2 rounded-control pr-3 pl-2 hairline sm:flex" aria-label="USDC balance">
      <TokenIcon asset={ASSETS.USDC} size={18} />
      {isPending || !data ? <Skeleton className="h-4 w-16" /> : <AnimatedUsd value={usdFromBase(data.usdcBalance)} className="num text-[13px]" />}
    </div>
  );
}
