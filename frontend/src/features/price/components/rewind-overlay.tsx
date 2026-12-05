"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { cn } from "@/components/ui/cn";
import { toSvgPath, type RewindGeometry } from "./rewind-geometry";

const REWIND_S = 0.6;
const HOLD_MS = 1900;
const EASE = [0.65, 0, 0.35, 1] as const;

/**
 * The signature moment on the chart: the loss band collapses into the entry line while the
 * trade's path retracts to the entry marker. Reduced motion: the entry line fades in and out.
 */
export function RewindOverlay({ geometry, onDone }: { geometry: RewindGeometry; onDone: () => void }) {
  const reduced = useReducedMotion() ?? false;
  useEffect(() => {
    const t = setTimeout(onDone, HOLD_MS);
    return () => clearTimeout(t);
  }, [geometry.id, onDone]);

  const { entry, exit, width, height, path } = geometry;
  const top = Math.min(entry.y, exit.y);
  const bandHeight = Math.abs(exit.y - entry.y);
  const reversed = [...path].reverse();
  const labelLeft = Math.min(Math.max(entry.x + 12, 8), width - 190);
  const labelTop = Math.min(Math.max(entry.y - 34, 8), height - 30);

  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 z-10 overflow-hidden"
      style={{ width, height }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: HOLD_MS / 1000, times: [0, 0.06, 0.82, 1] }}
    >
      {!reduced ? (
        <>
          <motion.div
            className={cn("absolute inset-x-0 border-y", geometry.losing ? "border-down/40 bg-down/15" : "border-up/40 bg-up/12")}
            initial={{ top, height: bandHeight }}
            animate={{ top: entry.y, height: 0 }}
            transition={{ duration: REWIND_S, ease: EASE }}
          />
          <svg className="absolute inset-0" width={width} height={height}>
            <motion.path
              d={toSvgPath(path)}
              fill="none"
              stroke="var(--color-mulligan)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: "drop-shadow(0 0 6px rgba(198,244,50,0.55))" }}
              initial={{ pathLength: 1 }}
              animate={{ pathLength: 0.001 }}
              transition={{ duration: REWIND_S, ease: EASE }}
            />
          </svg>
          <motion.div
            className="absolute top-0 left-0 -mt-[5px] -ml-[5px] size-2.5 rounded-full bg-mulligan shadow-[0_0_12px_rgba(198,244,50,0.8)]"
            initial={{ x: exit.x, y: exit.y }}
            animate={{ x: reversed.map((p) => p.x), y: reversed.map((p) => p.y) }}
            transition={{ duration: REWIND_S, ease: EASE }}
          />
          <span
            className="absolute -mt-2 -ml-2 size-4 animate-ripple rounded-full border-2 border-mulligan opacity-0 [animation-delay:540ms]"
            style={{ left: entry.x, top: entry.y }}
          />
        </>
      ) : null}
      <motion.div
        className="absolute inset-x-0 h-px bg-mulligan"
        style={{ top: entry.y }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0, 1, 0.6] }}
        transition={{ duration: 0.9, times: [0, reduced ? 0 : 0.5, 0.75, 1] }}
      />
      <motion.span
        className="num absolute rounded-chip bg-mulligan px-2 py-1 text-[11px] font-medium whitespace-nowrap text-on-accent"
        style={{ left: labelLeft, top: labelTop }}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduced ? 0 : REWIND_S * 0.85, duration: 0.2 }}
      >
        Rewound to entry · {geometry.entryLabel}
      </motion.span>
    </motion.div>
  );
}
