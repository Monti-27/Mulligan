import type { PositionStatus } from '@mulligan/schemas';
import type { FillKind } from './worker-program.js';

/** Pending status -> execute_* instruction that settles it. */
export const FILL_KIND: Partial<Record<PositionStatus, FillKind>> = {
  pending_open: 'open',
  pending_close: 'close',
  pending_mulligan: 'mulligan',
};

export const PENDING_STATUSES = ['pending_open', 'pending_close', 'pending_mulligan'] as const satisfies PositionStatus[];

export interface FillTiming {
  requestedAt: number;
  maxFillDelayS: number;
  maxPriceAgeS: number;
  cancelAfterS: number;
}

/** The program's window (SPEC 3.3): requested_at < publish_time <= requested_at + max_fill_delay_s. */
export function isFillablePublishTime(publishTime: number, t: FillTiming): boolean {
  return publishTime > t.requestedAt && publishTime <= t.requestedAt + t.maxFillDelayS;
}

/**
 * The update to ask Hermes for is the first one published strictly after this time: normally the
 * request itself; later if that price would already be stale on chain, or if an earlier attempt
 * with an update failed (e.g. confidence too wide), so a retry never reuses the same update.
 */
export function updateFloor(t: FillTiming, nowS: number, lastTriedPublishTime: number | null): number {
  return Math.max(t.requestedAt, nowS - t.maxPriceAgeS, lastTriedPublishTime ?? t.requestedAt);
}

/** Past this point no update can pass the program's checks, or the owner may cancel: stop. */
export function fillExpired(t: FillTiming, nowS: number): boolean {
  return nowS > t.requestedAt + t.cancelAfterS || nowS > t.requestedAt + t.maxFillDelayS + t.maxPriceAgeS;
}

/** Exponential backoff: base * 2^attempt, capped. `attempt` counts failures so far (>= 1). */
export function backoffMs(attempt: number, baseMs: number, capMs: number): number {
  return Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
}
