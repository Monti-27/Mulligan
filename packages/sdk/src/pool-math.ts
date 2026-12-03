import { BPS, ceilDiv, minBig, toBig, type IntLike } from "./int.js";

/** Exact bigint mirror of SPEC 3.4 (pool and LP math). */

/** LP deposit shares = supply == 0 ? amount : amount * supply / total_assets (floor). */
export function lpSharesForDeposit(input: { amount: IntLike; supply: IntLike; totalAssets: IntLike }): bigint {
  const amount = toBig(input.amount);
  const supply = toBig(input.supply);
  if (supply === 0n) return amount;
  const totalAssets = toBig(input.totalAssets);
  if (totalAssets <= 0n) throw new RangeError("pool has supply but no assets");
  return (amount * supply) / totalAssets;
}

/** LP withdraw amount = shares * total_assets / supply (floor). */
export function lpAmountForWithdraw(input: { shares: IntLike; supply: IntLike; totalAssets: IntLike }): bigint {
  const supply = toBig(input.supply);
  if (supply <= 0n) throw new RangeError("pool has no LP supply");
  return (toBig(input.shares) * toBig(input.totalAssets)) / supply;
}

/** Withdraw must keep (total_assets - amount) * max_utilization_bps >= reserved * 10_000. */
export function withdrawKeepsUtilization(input: {
  totalAssets: IntLike;
  amount: IntLike;
  reserved: IntLike;
  maxUtilizationBps: IntLike;
}): boolean {
  const remaining = toBig(input.totalAssets) - toBig(input.amount);
  return remaining >= 0n && remaining * toBig(input.maxUtilizationBps) >= toBig(input.reserved) * BPS;
}

/** Of every fee and premium, ceil_div(x * protocol_share_bps, 10_000) (at most x) goes to protocol_fees. */
export function splitProtocolShare(amount: IntLike, protocolShareBps: IntLike): { protocol: bigint; pool: bigint } {
  const x = toBig(amount);
  const protocol = minBig(ceilDiv(x * toBig(protocolShareBps), BPS), x);
  return { protocol, pool: x - protocol };
}

/** OI check: side_oi + size <= total_assets * max_oi_bps / 10_000. */
export function oiAllows(input: { sideOi: IntLike; size: IntLike; totalAssets: IntLike; maxOiBps: IntLike }): boolean {
  return toBig(input.sideOi) + toBig(input.size) <= (toBig(input.totalAssets) * toBig(input.maxOiBps)) / BPS;
}

/** Utilization check: reserved + reserve <= total_assets * max_utilization_bps / 10_000. */
export function utilizationAllows(input: {
  reserved: IntLike;
  reserve: IntLike;
  totalAssets: IntLike;
  maxUtilizationBps: IntLike;
}): boolean {
  return (
    toBig(input.reserved) + toBig(input.reserve) <= (toBig(input.totalAssets) * toBig(input.maxUtilizationBps)) / BPS
  );
}
