"use client";

import { useMemo } from "react";
import { useNow } from "@/components/ui/use-now";
import { usePositionUi } from "@/features/positions/components/position-ui-store";
import { usePositions } from "@/features/positions/hooks/use-positions";
import { priceFromE8 } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import type { ChartFocus } from "./chart-canvas";

const LIVE = new Set(["open", "pending_close", "pending_mulligan"]);

/** The position the chart draws lines for: the selected one, else the newest live one. */
export function useChartFocus(symbol: string): ChartFocus | null {
  const { wallet } = useSession();
  const { data } = usePositions(wallet);
  const selected = usePositionUi((s) => s.selected);
  const now = useNow();
  const live = (data ?? []).filter((p) => p.symbol === symbol && LIVE.has(p.status) && p.entryPriceE8 && p.openedAt !== null);
  const pos = live.find((p) => p.address === selected) ?? live[0];
  const mulliganActive = Boolean(pos && pos.status === "open" && pos.mulliganUntil !== null && now <= pos.mulliganUntil);
  const side = pos?.side;
  const entry = pos?.entryPriceE8;
  const liq = pos?.liquidationPriceE8 ?? null;
  const openedAt = pos?.openedAt ?? null;
  return useMemo(
    () =>
      side && entry && openedAt !== null
        ? { side, entry: priceFromE8(entry), liquidation: liq ? priceFromE8(liq) : null, openedAt, mulliganActive }
        : null,
    [side, entry, liq, openedAt, mulliganActive],
  );
}
