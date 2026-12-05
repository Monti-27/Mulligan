import type { Pool, PublicConfig } from "@mulligan/schemas";
import { splitProtocolShare } from "@mulligan/sdk/math";

/**
 * Pool accounting for paper mode, mirroring program/.../state/pool.rs line for line:
 * fees and premiums are split with the protocol, settlement moves
 * `collateral - payout - protocol share of the close fee` into LP assets.
 */

const big = (v: string) => BigInt(v);
const str = (v: bigint) => v.toString();

export function withUtilization(pool: Pool): Pool {
  const assets = big(pool.totalAssets);
  const utilizationBps = assets > 0n ? Number((big(pool.reserved) * 10_000n) / assets) : 0;
  return { ...pool, utilizationBps: Math.min(utilizationBps, 10_000) };
}

/** Opening fill: lock collateral, reserve liquidity, book fee and premium. */
export function bookOpen(
  pool: Pool,
  config: PublicConfig,
  fill: { collateral: bigint; reserve: bigint; openFee: bigint; premium: bigint },
): Pool {
  const fee = splitProtocolShare(fill.openFee, config.protocolShareBps);
  const prem = splitProtocolShare(fill.premium, config.protocolShareBps);
  return withUtilization({
    ...pool,
    collateralLocked: str(big(pool.collateralLocked) + fill.collateral),
    reserved: str(big(pool.reserved) + fill.reserve),
    protocolFees: str(big(pool.protocolFees) + fee.protocol + prem.protocol),
    totalAssets: str(big(pool.totalAssets) + fee.pool + prem.pool),
    feesEarned: str(big(pool.feesEarned) + fill.openFee),
    premiumsEarned: str(big(pool.premiumsEarned) + fill.premium),
  });
}

/** Close, mulligan or liquidation. */
export function bookSettle(
  pool: Pool,
  config: PublicConfig,
  s: { collateral: bigint; reserve: bigint; payout: bigint; closeFee: bigint; refund: bigint },
): Pool {
  const { protocol } = splitProtocolShare(s.closeFee, config.protocolShareBps);
  const lpDelta = s.collateral - s.payout - protocol;
  const assets = big(pool.totalAssets) + lpDelta;
  return withUtilization({
    ...pool,
    collateralLocked: str(big(pool.collateralLocked) - s.collateral),
    reserved: str(big(pool.reserved) - s.reserve),
    totalAssets: str(assets > 0n ? assets : 0n),
    protocolFees: str(big(pool.protocolFees) + protocol),
    feesEarned: str(big(pool.feesEarned) + s.closeFee),
    refundsPaid: str(big(pool.refundsPaid) + s.refund),
  });
}

/** A fresh pool seeded the way the init script seeds devnet. */
export function seededPool(address: string, seedLiquidity: bigint, maxUtilizationBps: number): Pool {
  return {
    address,
    totalAssets: str(seedLiquidity),
    reserved: "0",
    escrow: "0",
    collateralLocked: "0",
    protocolFees: "0",
    feesEarned: "0",
    premiumsEarned: "0",
    refundsPaid: "0",
    lpSupply: str(seedLiquidity),
    maxUtilizationBps,
    utilizationBps: 0,
  };
}
