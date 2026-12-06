"use client";

import { Droplet } from "@/components/ui/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip } from "@/components/ui/tooltip";
import { useNow } from "@/components/ui/use-now";
import { useFaucet, useUser } from "@/features/account/hooks/use-account";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { formatCountdown, formatUsd } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";

/** "Get test USDC". Signed out it signs in first; during cooldown it says when the next drip is. */
export function FaucetButton({
  className,
  variant = "secondary",
  label = "Get test USDC",
  compactOnMobile = false,
}: {
  className?: string;
  variant?: "secondary" | "primary";
  label?: string;
  compactOnMobile?: boolean;
}) {
  const { authenticated, login, wallet } = useSession();
  const user = useUser(wallet);
  const markets = useMarkets();
  const faucet = useFaucet();
  const now = useNow();
  const amount = markets.data?.config.faucetAmount;
  const waitS = user.data && now > 0 ? user.data.canFaucetAt - now : 0;
  const coolingDown = authenticated && waitS > 0;

  const onClick = () => {
    if (!authenticated) return login();
    faucet.mutate(undefined, {
      onSuccess: () => toast.success(amount ? `${formatUsd(amount, { decimals: 0 })} test USDC added` : "Test USDC added"),
      onError: (e) => toast.error(e.message),
    });
  };

  const button = (
    <Button
      variant={variant}
      size="md"
      onClick={onClick}
      disabled={faucet.isPending || coolingDown}
      aria-label={coolingDown ? `Faucet available in ${formatCountdown(waitS)}` : label}
      className={cn(compactOnMobile && "h-9 max-sm:w-9 max-sm:px-0", className)}
    >
      {faucet.isPending ? <Spinner className="size-3.5" /> : <Droplet aria-hidden className="size-3.5" />}
      <span className={cn(compactOnMobile && "max-sm:sr-only")}>{label}</span>
    </Button>
  );

  if (!coolingDown) return button;
  return (
    <Tooltip content={`Next drip in ${formatCountdown(waitS)}`}>
      <span tabIndex={0} className="rounded-control">
        {button}
      </span>
    </Tooltip>
  );
}
