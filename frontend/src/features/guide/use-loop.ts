"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

/**
 * Phase of a repeating animation, 0 to 1, advanced every frame. With reduced motion the scene
 * holds a single representative frame instead of animating.
 */
export function useLoop(durationMs: number, stillAt = 0.8): number {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(reduce ? stillAt : 0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setPhase(((now - start) % durationMs) / durationMs);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [durationMs, reduce]);
  return reduce ? stillAt : phase;
}

/** Elapsed seconds since mount, for scenes that scroll forever rather than loop. */
export function useClock(): number {
  const reduce = useReducedMotion();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setSeconds((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);
  return seconds;
}

/** Progress through the stretch [from, to] of a loop, clamped to 0..1 and eased. */
export function segment(phase: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (phase - from) / (to - from)));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
