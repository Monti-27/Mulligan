"use client";

import type { Position } from "@mulligan/schemas";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { REPLAY } from "@/features/price/components/rewind-camera";
import { PnlRefundCount } from "./pnl-text";
import { PositionRow } from "./position-row";
import { usePositionUi, type MulliganMoment } from "./position-ui-store";
import { ReceiptFace } from "./receipt-face";

/** The row turns into its receipt shortly after the refund has landed on the chart. */
const FLIP_AFTER_REFUND_MS = 700;

/**
 * Plays the mulligan moment on a position: as the refund lands on the chart, the P&L counts from
 * the loss to what is left of it after the refund, then the row flips into its receipt. Reduced motion: cross-fade instead of the flip.
 */
export function MulliganMomentItem({ position, moment }: { position: Position; moment: MulliganMoment }) {
  const reduced = useReducedMotion() ?? false;
  const dismiss = usePositionUi((s) => s.dismissMoment);
  const [flipped, setFlipped] = useState(false);
  const delayS = reduced ? 0 : REPLAY.leadS + REPLAY.refundAtS;
  useEffect(() => {
    const t = setTimeout(() => setFlipped(true), (delayS + REPLAY.refundS) * 1000 + FLIP_AFTER_REFUND_MS);
    return () => clearTimeout(t);
  }, [moment.id, delayS]);

  const enter = reduced ? { opacity: 0 } : { opacity: 0, rotateX: 90 };
  const exit = reduced ? { opacity: 0 } : { opacity: 0, rotateX: -90 };
  return (
    <div className="[perspective:900px]" aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        {flipped ? (
          <motion.div key="receipt" className="lg:border-b lg:border-border lg:px-2 lg:py-1.5" initial={enter} animate={{ opacity: 1, rotateX: 0 }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}>
            <ReceiptFace position={position} onDismiss={() => dismiss(position.address)} />
          </motion.div>
        ) : (
          <motion.div key="row" exit={exit} transition={{ duration: 0.16, ease: [0.4, 0, 1, 1] }}>
            <PositionRow position={position} mulliganDone pnlSlot={<PnlRefundCount pnl={BigInt(moment.pnl)} refund={BigInt(moment.refund)} durationS={REPLAY.refundS} delayS={delayS} />} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
