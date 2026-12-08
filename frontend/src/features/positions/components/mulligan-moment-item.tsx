"use client";

import type { Position } from "@mulligan/schemas";
import { useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { REPLAY } from "@/features/price/components/rewind-camera";
import { PnlRefundCount } from "./pnl-text";
import { PositionRow } from "./position-row";
import { usePositionUi, type MulliganMoment } from "./position-ui-store";

/** The settled row stays a beat after the chart replay ends, then the trade lives in History. */
const LINGER_MS = 1200;

/**
 * A position whose mulligan just filled. While the chart replays the trade, the row keeps its
 * place: the P&L counts from the loss to what is left after the refund and the actions give way
 * to the refunded amount. Then the row leaves for History.
 */
export function MulliganMomentItem({ position, moment }: { position: Position; moment: MulliganMoment }) {
  const reduced = useReducedMotion() ?? false;
  const dismiss = usePositionUi((s) => s.dismissMoment);
  const delayS = reduced ? 0 : REPLAY.leadS + REPLAY.refundAtS;
  useEffect(() => {
    const t = setTimeout(() => dismiss(position.address), (REPLAY.leadS + REPLAY.totalS) * 1000 + LINGER_MS);
    return () => clearTimeout(t);
  }, [moment.id, position.address, dismiss]);

  const pnl = BigInt(moment.pnl);
  const refund = BigInt(moment.refund);
  return (
    <div aria-live="polite">
      <PositionRow position={position} settled={{ pnl, refund }} pnlSlot={<PnlRefundCount pnl={pnl} refund={refund} durationS={REPLAY.refundS} delayS={delayS} />} />
    </div>
  );
}
