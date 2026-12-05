const BPS = 10_000;

export interface SigmaInputs {
  /** Current on-chain sigma_daily_bps. */
  current: number;
  /** Realized sigma from candles, in bps. */
  realized: number;
  floor: number;
  /** sigma_max_step_bps: the largest move per update, relative to the current sigma. */
  maxStepBps: number;
}

/** Mirror of the program's sigma_step_ok: |new - old| <= ceil_div(old * max_step_bps, 10_000). */
export function maxSigmaStep(current: number, maxStepBps: number): number {
  return Math.floor((current * maxStepBps + BPS - 1) / BPS);
}

/**
 * Next sigma for set_sigma: the realized value raised to the floor, then moved at most one step
 * from the current value. Null when nothing changes or no valid value exists in one step
 * (the program would reject with SigmaBelowFloor or SigmaStepTooLarge).
 */
export function nextSigma(s: SigmaInputs): number | null {
  const step = maxSigmaStep(s.current, s.maxStepBps);
  const target = Math.max(Math.round(s.realized), s.floor);
  const next = Math.min(s.current + step, Math.max(s.current - step, target));
  if (next < s.floor || next === s.current) return null;
  return next;
}
