import { Pill } from "@/components/ui/pill";
import { Tooltip } from "@/components/ui/tooltip";
import { isLiveMode } from "@/lib/env";

/** Says plainly what the user is trading against. */
export function ModeBadge({ className }: { className?: string }) {
  if (isLiveMode) {
    return (
      <Tooltip content="Solana devnet. Prices from Pyth, fills by the on-chain program.">
        <Pill tone="accent" className={className}>
          Devnet
        </Pill>
      </Tooltip>
    );
  }
  return (
    <Tooltip content="Paper trading: live Coinbase SOL-USD prices, the program's fill, mulligan and liquidation rules, balances kept in this browser.">
      <Pill className={className}>
        <span aria-hidden className="size-1.5 rounded-full bg-accent" />
        Paper
      </Pill>
    </Tooltip>
  );
}
