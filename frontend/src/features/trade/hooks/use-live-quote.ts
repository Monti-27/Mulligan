"use client";

import type { QuoteResponse, Side } from "@mulligan/schemas";
import { quote } from "@mulligan/sdk/math";
import { useMemo } from "react";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { usePrice } from "@/features/price/hooks/use-price";
import { DEFAULT_MARKET } from "@/lib/markets/registry";

export interface ExampleTrade {
  collateralUsd: number;
  leverageX10: number;
  /** Index of the mulligan window, or null for no mulligan. */
  windowIndex: number | null;
  side?: Side;
}

/**
 * Quote for an example trade from live market data, computed with the same @mulligan/sdk quote the
 * backend serves (no request per example). Null until the market and a mark price are known.
 */
export function useLiveQuote(trade: ExampleTrade, symbol = DEFAULT_MARKET): QuoteResponse | null {
  const { data } = useMarket(symbol);
  const { tick } = usePrice(symbol);
  const market = data?.market;
  const config = data?.config;
  const markE8 = tick?.priceE8 ?? market?.markPriceE8 ?? null;
  const { collateralUsd, leverageX10, windowIndex, side = "long" } = trade;
  return useMemo(() => {
    if (!market || !config || !markE8) return null;
    try {
      return quote({
        market,
        config,
        side,
        collateral: BigInt(Math.round(collateralUsd * 1_000_000)),
        leverageX10,
        mulliganWindowIndex: windowIndex,
        markE8: BigInt(markE8),
      });
    } catch {
      return null;
    }
  }, [market, config, markE8, collateralUsd, leverageX10, windowIndex, side]);
}

/** What a trader can lose inside the window with an mulligan: premium + both fees. */
export function worstCaseWithMulligan(q: QuoteResponse): bigint {
  return BigInt(q.mulliganPremium) + BigInt(q.openFee) + BigInt(q.closeFeeEstimate);
}

/** Mulligan price as % of size for one window (premium is linear in size, so any size gives the same %). */
export function useMulliganPct(windowIndex: number, symbol = DEFAULT_MARKET): number | null {
  const q = useLiveQuote({ collateralUsd: 100, leverageX10: 100, windowIndex }, symbol);
  if (!q) return null;
  const size = BigInt(q.sizeUsd);
  return size > 0n ? Number((BigInt(q.mulliganPremium) * 100_000n) / size) / 1000 : null;
}
