"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { VIEW_H, VIEW_W } from "./guide-chart";

/** The scene's drawing surface: a fixed 320 x 200 box that scales to the dialog's width. */
export function Stage({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg className="guide-stage" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} role="img" aria-label={label}>
      <defs>
        <pattern id="guide-hatch-down" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-down)" strokeWidth="1.2" strokeOpacity="0.55" />
        </pattern>
        <pattern id="guide-hatch-text" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-text)" strokeWidth="1" strokeOpacity="0.13" />
        </pattern>
        <linearGradient id="guide-liq-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-down)" stopOpacity="0.32" />
          <stop offset="1" stopColor="var(--color-down)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {children}
    </svg>
  );
}

/** A value tag pinned to a level on the chart, like an exchange's price label. */
export function Tag({ x, y, children, tone = "plain", anchor = "start" }: {
  x: number;
  y: number;
  children: string;
  tone?: "plain" | "up" | "down" | "solid";
  anchor?: "start" | "end";
}) {
  const w = children.length * 5.6 + 12;
  const left = anchor === "end" ? x - w : x;
  return (
    <g className="guide-tag" data-tone={tone}>
      <rect x={left} y={y - 7.5} width={w} height={15} rx={3} />
      <text x={left + w / 2} y={y + 3.4} textAnchor="middle">
        {children}
      </text>
    </g>
  );
}

/** The live end of a price line. */
export function Head({ x, y, tone = "plain" }: { x: number; y: number; tone?: "plain" | "up" | "down" }) {
  return <rect className="guide-head" data-tone={tone} x={x - 3.5} y={y - 3.5} width={7} height={7} rx={1} />;
}

/** Labelled control chip under a scene. `on` gives it the solid, hatched look of a selected control. */
export function Chip({ label, on = false, tone, onClick, children, wide = false }: {
  label?: string;
  on?: boolean;
  tone?: "up" | "down";
  onClick?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const body = (
    <span className="guide-chip" data-on={on} data-tone={tone}>
      {children}
    </span>
  );
  return (
    <div className={cn("guide-chip-cell", wide && "guide-chip-wide")}>
      {label !== undefined ? <span className="guide-chip-label">{label || "\u00a0"}</span> : null}
      {onClick ? (
        <button type="button" aria-pressed={on} onClick={onClick}>
          {body}
        </button>
      ) : (
        body
      )}
    </div>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="guide-chips">{children}</div>;
}
