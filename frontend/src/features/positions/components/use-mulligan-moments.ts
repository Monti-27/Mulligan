"use client";

import type { Position } from "@mulligan/schemas";
import { useEffect } from "react";
import { usePositionUi } from "./position-ui-store";

/** Starts the mulligan moment when a position this tab asked to mulligan settles as mulliganed. */
export function useMulliganMoments(positions: Position[] | undefined) {
  const requested = usePositionUi((s) => s.requestedMulligans);
  const moments = usePositionUi((s) => s.moments);
  const start = usePositionUi((s) => s.startMoment);
  useEffect(() => {
    for (const p of positions ?? []) {
      if (!requested[p.address] || moments[p.address]) continue;
      if (p.status !== "mulliganed" || !p.entryPriceE8 || !p.exitPriceE8 || p.openedAt === null) continue;
      start({
        position: p.address,
        symbol: p.symbol,
        side: p.side,
        entryPriceE8: p.entryPriceE8,
        exitPriceE8: p.exitPriceE8,
        openedAt: p.openedAt,
        pnl: p.pnl,
        refund: p.refund,
      });
    }
  }, [positions, requested, moments, start]);
}
