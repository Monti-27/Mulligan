import { isLiquidatable, pnlFor } from '@mulligan/sdk';
import type { Market, Position, PositionStatus } from '@mulligan/schemas';

/** Statuses `liquidate` accepts (SPEC 3.3). */
export const LIVE_STATUSES = ['open', 'pending_close', 'pending_mulligan'] as const satisfies PositionStatus[];
const LIVE: ReadonlySet<PositionStatus> = new Set(LIVE_STATUSES);

/** Program rule at `markE8`: collateral + pnl - close_fee <= ceil_div(size * maintenance_bps, 10_000). */
export function liquidatableAt(
  position: Position,
  market: Pick<Market, 'maintenanceBps' | 'maxProfitBps'>,
  closeFeeBps: number,
  markE8: bigint,
): boolean {
  if (!LIVE.has(position.status) || position.entryPriceE8 === null) return false;
  const size = BigInt(position.sizeUsd);
  const pnl = pnlFor(position.side, size, BigInt(position.entryPriceE8), markE8, market.maxProfitBps);
  return isLiquidatable({
    collateral: BigInt(position.collateral),
    size,
    closeFeeBps,
    maintenanceBps: market.maintenanceBps,
    pnl,
  });
}
