import type { Side } from "@mulligan/schemas";

/**
 * Owner: A5. Worst acceptable fill price for a market order, `slippageBps` away from the mark
 * in the trader's unfavourable direction (SPEC 3.3 slippage rules):
 * open long / close short pay up to mark * (1 + s); open short / close long accept down to mark * (1 - s).
 */
const BPS = 10_000n;

export function acceptablePriceE8(markE8: bigint, side: Side, action: "open" | "close", slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10_000) {
    throw new RangeError("slippageBps must be an integer in [0, 10000)");
  }
  const paysMore = (side === "long") === (action === "open");
  const bps = BigInt(slippageBps);
  return paysMore ? (markE8 * (BPS + bps)) / BPS : (markE8 * (BPS - bps) + BPS - 1n) / BPS;
}
