"use client";

import type { Market } from "@mulligan/schemas";
import { useQuote } from "@/features/trade/hooks/use-trade";

/**
 * Mulligan price as a percent of position size for one window. Quotes the market's max size so
 * rounding is negligible (the premium is linear in size). Null until the quote arrives.
 */
export function useMulliganRatePct(market: Market, windowIndex: number): number | null {
  const collateral = (BigInt(market.maxPositionUsd) * 10n) / BigInt(market.maxLeverageX10);
  const { data } = useQuote({
    symbol: market.symbol,
    side: "long",
    collateral: String(collateral),
    leverageX10: market.maxLeverageX10,
    mulliganWindowIndex: windowIndex,
  });
  if (!data) return null;
  const size = BigInt(data.sizeUsd);
  return size > 0n ? Number((BigInt(data.mulliganPremium) * 100_000n) / size) / 1000 : null;
}
