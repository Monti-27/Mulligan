import { liquidationPriceE8 } from '@mulligan/sdk';
import type { Position } from '@mulligan/schemas';
import { liquidatableAt } from './liquidation-check.js';

const market = { maintenanceBps: 100, maxProfitBps: 9000 };
const CLOSE_FEE_BPS = 10;
const ENTRY = 15_000_000_000n; // $150

const position = (side: Position['side'], status: Position['status'] = 'open') =>
  ({
    status,
    side,
    collateral: '100000000', // $100
    sizeUsd: '1000000000', // $1,000 (10x)
    entryPriceE8: ENTRY.toString(),
  }) as Position;

describe('liquidatableAt', () => {
  it.each(['long', 'short'] as const)('flips exactly at the SDK liquidation price (%s)', (side) => {
    const p = position(side);
    const boundary = liquidationPriceE8({
      side,
      collateral: BigInt(p.collateral),
      size: BigInt(p.sizeUsd),
      entryE8: ENTRY,
      closeFeeBps: CLOSE_FEE_BPS,
      maintenanceBps: market.maintenanceBps,
    });
    const safe = side === 'long' ? boundary + 1n : boundary - 1n;
    expect(liquidatableAt(p, market, CLOSE_FEE_BPS, boundary)).toBe(true);
    expect(liquidatableAt(p, market, CLOSE_FEE_BPS, safe)).toBe(false);
  });

  it('applies to pending close and pending mulligan, not to settled or unopened positions', () => {
    const crash = 1_000_000_000n;
    expect(liquidatableAt(position('long', 'pending_close'), market, CLOSE_FEE_BPS, crash)).toBe(true);
    expect(liquidatableAt(position('long', 'pending_mulligan'), market, CLOSE_FEE_BPS, crash)).toBe(true);
    expect(liquidatableAt(position('long', 'closed'), market, CLOSE_FEE_BPS, crash)).toBe(false);
    expect(liquidatableAt({ ...position('long', 'pending_open'), entryPriceE8: null }, market, CLOSE_FEE_BPS, crash)).toBe(
      false,
    );
  });
});
