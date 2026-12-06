"use client";

import type { Position } from "@mulligan/schemas";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { CAMERA_LEAD_S } from "@/features/price/components/rewind-camera";
import { PnlCountToZero } from "./pnl-text";
import { PositionRow } from "./position-row";
import { usePositionUi, type MulliganMoment } from "./position-ui-store";
import { ReceiptFace } from "./receipt-face";

const REWIND_S = 0.6;
/** The chart spends CAMERA_LEAD_S focusing on the trade before it rewinds; the count waits for it. */
const FLIP_AFTER_COUNT_MS = 180;

/**
 * Plays the mulligan moment on a position: P&L counts back to $0.00 while the chart rewinds,
 * then the row flips into its receipt. Reduced motion: cross-fade instead of the flip.
 */
export function MulliganMomentItem({ position, moment }: { position: Position; moment: MulliganMoment }) {
  const reduced = useReducedMotion() ?? false;
  const dismiss = usePositionUi((s) => s.dismissMoment);
  const [flipped, setFlipped] = useState(false);
  const leadS = reduced ? 0 : CAMERA_LEAD_S;
  useEffect(() => {
    const t = setTimeout(() => setFlipped(true), (leadS + REWIND_S) * 1000 + FLIP_AFTER_COUNT_MS);
    return () => clearTimeout(t);
  }, [moment.id, leadS]);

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
            <PositionRow position={position} mulliganDone pnlSlot={<PnlCountToZero from={BigInt(moment.pnl)} durationS={REWIND_S} delayS={leadS} />} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
