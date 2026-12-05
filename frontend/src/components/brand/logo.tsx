"use client";

import { useId } from "react";
import { cn } from "@/components/ui/cn";
import { LOGO } from "./logo-paths";

/** Under this rendered cap height the hatch would blur, so the first stroke becomes a plain outline. */
const SMALL_CAP_PX = 40;

/** The stroke that gets taken back: hatched inside an outline, or outline only at small sizes. */
function First({ shape, hatch, small, id }: { shape: string; hatch: string; small: boolean; id: string }) {
  return (
    <>
      <clipPath id={id}>
        <path d={shape} />
      </clipPath>
      <g clipPath={`url(#${id})`} fill="none" stroke="currentColor">
        {small ? null : <path d={hatch} strokeWidth="8" />}
        <path d={shape} strokeWidth={small ? 32 : 16} />
      </g>
    </>
  );
}

/**
 * The Mulligan symbol: a lowercase m as the same arch drawn twice. The first is hatched, the way
 * the site marks a stretch that gets voided; the second is solid. 192 x 144 on an 8 px grid.
 * `size` is the rendered height.
 */
export function MulliganMark({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 192 144" height={size} width={(size * 192) / 144} className={cn("shrink-0 text-text", className)} aria-hidden>
      <First shape={LOGO.archFirst} hatch={LOGO.archHatch} small={size < SMALL_CAP_PX} id={`${id}s`} />
      <path d={LOGO.archSecond} fill="currentColor" />
    </svg>
  );
}

/**
 * Primary logo: symbol and wordmark on one baseline. The symbol is as tall as the capitals, the
 * two l's are the symbol's own stem, and the gap between symbol and word is one and a half stems.
 * `size` is the rendered cap height; the g hangs below it.
 */
export function Wordmark({ className, size = 16 }: { className?: string; size?: number }) {
  const id = useId();
  const small = size < SMALL_CAP_PX;
  const h = LOGO.capHeight + LOGO.descender;
  return (
    <svg
      viewBox={`0 0 ${LOGO.width} ${h}`}
      height={(size * h) / LOGO.capHeight}
      width={(size * LOGO.width) / LOGO.capHeight}
      className={cn("shrink-0 text-text", className)}
      role="img"
      aria-label="Mulligan"
    >
      <First shape={LOGO.archFirst} hatch={LOGO.archHatch} small={small} id={`${id}s`} />
      <path d={LOGO.archSecond} fill="currentColor" />
      <path d={LOGO.letters} transform={`translate(${LOGO.lettersX} 0)`} fill="currentColor" />
      <First shape={LOGO.slabFirst} hatch={LOGO.slabHatch} small={small} id={`${id}w`} />
      <path d={LOGO.slabSecond} fill="currentColor" />
    </svg>
  );
}
