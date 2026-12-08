"use client";

import { useEffect, type CSSProperties } from "react";
import { minus } from "@/components/display";
import { formatUsd } from "@/lib/format";
import { REPLAY } from "./rewind-camera";
import { replayOutcome, toSvgPath, type RewindGeometry } from "./rewind-geometry";
import "./rewind-overlay.css";

export interface ReplayFacts {
  side: "long" | "short";
  /** Realized P&L of the trade at the mulligan fill, signed base units. */
  pnl: bigint;
  /** What the pool paid back, base units. Never more than the loss or the cap. */
  refund: bigint;
  entryLabel: string;
  exitLabel: string;
}

const CARD_W = 232;
const CARD_H = 128;
const usd = (units: bigint, signed = false) => minus(formatUsd(units, { signed }));

/**
 * The mulligan replay on the chart: the stretch the trade was open is marked, its path is drawn
 * from entry to the mulligan fill, the loss between the two is shaded, and then the refund clears
 * it. A small ledger spells out the same thing in numbers. Timing lives in CSS (see REPLAY).
 */
export function RewindOverlay({ geometry, facts, onDone }: { geometry: RewindGeometry; facts: ReplayFacts; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, REPLAY.totalS * 1000);
    return () => clearTimeout(t);
  }, [geometry.id, onDone]);

  const { entry, exit, width, height, path } = geometry;
  const outcome = replayOutcome(facts.pnl, facts.refund);
  const losing = outcome === "refunded" || outcome === "capped";
  const left = facts.pnl + facts.refund;
  const line = toSvgPath(path);
  const area = `${line} L${exit.x.toFixed(1)},${entry.y.toFixed(1)} Z`;
  const below = exit.y >= entry.y;
  const compact = width < 560;
  const labelsRight = exit.x + 132 < width;
  // The ledger takes the top corner away from the trade and its tags, or drops to the bottom
  // when the trade reaches up into that corner.
  const busy = { x0: labelsRight ? entry.x - 6 : entry.x - 138, x1: labelsRight ? exit.x + 138 : exit.x + 6, y0: Math.min(entry.y, exit.y) - 30 };
  const cardRight = !compact && busy.x0 < CARD_W + 20 && busy.x1 < width - CARD_W - 20;
  const cardX0 = compact ? 0 : cardRight ? width - CARD_W - 12 : 12;
  const cardX1 = compact ? width : cardX0 + CARD_W;
  const cardBottom = busy.x0 < cardX1 && busy.x1 > cardX0 && busy.y0 < CARD_H + 20;
  const exitLabelTop = Math.min(Math.max(exit.y + (below ? 7 : -27), 4), height - 24);
  const entryLabelTop = Math.min(Math.max(entry.y + (below ? -27 : 7), 4), height - 24);
  const labelStyle = (top: number): CSSProperties => (labelsRight ? { left: exit.x + 10, top } : { right: width - entry.x + 10, top });
  const vars = {
    "--replay-draw": `${REPLAY.drawS}s`,
    "--replay-refund-at": `${REPLAY.refundAtS}s`,
    "--replay-refund": `${REPLAY.refundS}s`,
    "--replay-fade-at": `${REPLAY.fadeAtS}s`,
    "--replay-fade": `${REPLAY.totalS - REPLAY.fadeAtS}s`,
    width,
    height,
  } as CSSProperties;

  return (
    <div aria-hidden className="replay" data-outcome={outcome} style={vars}>
      <div className="replay-span" style={{ left: entry.x, width: exit.x - entry.x }} />
      <div className="replay-level" style={{ top: entry.y }} />
      <div className="replay-level" data-kind="exit" style={{ top: exit.y }} />
      <svg className="replay-plot" width={width} height={height}>
        <defs>
          <pattern id="replay-hatch-down" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-down)" strokeWidth="1.2" strokeOpacity="0.7" />
          </pattern>
        </defs>
        {losing ? <path className="replay-loss" d={area} fill="url(#replay-hatch-down)" /> : null}
        {outcome === "profit" ? <path className="replay-gain" d={area} /> : null}
        <path className="replay-path" d={line} pathLength={1} />
        <rect className="replay-dot" x={entry.x - 3.5} y={entry.y - 3.5} width={7} height={7} rx={1} />
        <rect className="replay-dot replay-dot-exit" x={exit.x - 3.5} y={exit.y - 3.5} width={7} height={7} rx={1} />
      </svg>
      <span className="replay-tag" style={labelStyle(entryLabelTop)}>
        Entry <b>{facts.entryLabel}</b>
      </span>
      <span className="replay-tag replay-tag-exit" style={labelStyle(exitLabelTop)}>
        Mulligan <b>{facts.exitLabel}</b>
      </span>
      <dl className="replay-card" data-compact={compact} data-bottom={cardBottom} style={compact ? undefined : cardRight ? { right: 12 } : { left: 12 }}>
        <div className="replay-row">
          <dt>{losing ? "Trade loss" : outcome === "profit" ? "Trade gain" : "Trade P&L"}</dt>
          <dd data-tone={losing ? "down" : outcome === "profit" ? "up" : undefined}>{usd(facts.pnl, true)}</dd>
        </div>
        <div className="replay-row replay-late">
          <dt>{outcome === "capped" ? "Refunded (your collateral)" : "Refunded"}</dt>
          <dd data-words={!losing}>{losing ? usd(facts.refund, true) : "Not needed"}</dd>
        </div>
        <div className="replay-row replay-late replay-total">
          <dt>{losing ? "Loss after refund" : "You keep"}</dt>
          <dd data-tone={left < 0n ? "down" : left > 0n ? "up" : undefined}>{usd(left, !losing)}</dd>
        </div>
        <p className="replay-late">{losing ? "Premium and fees are not refunded." : "No loss, so the pool refunds nothing."}</p>
      </dl>
    </div>
  );
}
