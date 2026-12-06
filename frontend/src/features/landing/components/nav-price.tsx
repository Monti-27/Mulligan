"use client";

import { TokenIcon } from "@/components/ui/token-icon";
import { usePrice } from "@/features/price/hooks/use-price";
import { ASSETS, DEFAULT_MARKET } from "@/lib/markets/registry";

/** Live SOL price in the nav. */
export function NavPrice() {
  const { tick } = usePrice(DEFAULT_MARKET);
  return (
    <span className="hidden h-10 items-center gap-2 rounded-control border border-white/10 pr-3 pl-2 text-[13px] text-text sm:inline-flex">
      <TokenIcon asset={ASSETS.SOL} size={22} />
      <span className="num">{tick ? `$${tick.price.toFixed(2)}` : "SOL"}</span>
    </span>
  );
}
