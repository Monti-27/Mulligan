"use client";

import type { Position } from "@mulligan/schemas";
import { useEffect, useRef } from "react";
import { usePositionUi } from "./position-ui-store";

const LIVE = new Set(["open", "pending_close", "pending_mulligan"]);

/**
 * Starts the mulligan moment when a position settles as mulliganed in front of the user: one this
 * tab asked to mulligan, or one that was live here and got liquidated inside its window (the
 * program refunds that the same way).
 */
export function useMulliganMoments(positions: Position[] | undefined) {
  const requested = usePositionUi((s) => s.requestedMulligans);
  const moments = usePositionUi((s) => s.moments);
  const start = usePositionUi((s) => s.startMoment);
  const seenLive = useRef(new Set<string>());
  useEffect(() => {
    for (const p of positions ?? []) {
      if (LIVE.has(p.status)) seenLive.current.add(p.address);
      if (p.status !== "mulliganed" || moments[p.address]) continue;
      if (!requested[p.address] && !seenLive.current.has(p.address)) continue;
      seenLive.current.delete(p.address);
      if (!p.entryPriceE8 || !p.exitPriceE8 || p.openedAt === null) continue;
      start({
        position: p.address,
        symbol: p.symbol,
        side: p.side,
        entryPriceE8: p.entryPriceE8,
        exitPriceE8: p.exitPriceE8,
        openedAt: p.openedAt,
        closedAt: Math.max(p.closedAt ?? Math.floor(Date.now() / 1000), p.openedAt),
        pnl: p.pnl,
        refund: p.refund,
      });
    }
  }, [positions, requested, moments, start]);
}
