import { describe, expect, it } from "vitest";
import { bookOpen, bookSettle, seededPool } from "./ledger";
import { paperConfig } from "./deployment";

const POOL = "11111111111111111111111111111111";

describe("paper ledger", () => {
  it("books fees and premium with the protocol share, then settles a loss into LP assets", () => {
    const seed = 1_000_000_000_000n;
    let pool = seededPool(POOL, seed, 8000);
    pool = bookOpen(pool, paperConfig, { collateral: 100_000_000n, reserve: 600_000_000n, openFee: 300_000n, premium: 1_000_000n });
    // 25% protocol share (ceil): fee 75_000, premium 250_000.
    expect(pool.protocolFees).toBe("325000");
    expect(BigInt(pool.totalAssets)).toBe(seed + 225_000n + 750_000n);
    expect(pool.utilizationBps).toBeGreaterThan(0);

    // Trader loses 40 USDC, pays a 0.3 USDC close fee, gets 59.7 back.
    pool = bookSettle(pool, paperConfig, { collateral: 100_000_000n, reserve: 600_000_000n, payout: 59_700_000n, closeFee: 300_000n, refund: 0n });
    expect(pool.collateralLocked).toBe("0");
    expect(pool.reserved).toBe("0");
    expect(BigInt(pool.totalAssets)).toBe(seed + 975_000n + 100_000_000n - 59_700_000n - 75_000n);
  });

  it("counts mulligan refunds", () => {
    let pool = seededPool(POOL, 1_000_000_000_000n, 8000);
    pool = bookSettle(pool, paperConfig, { collateral: 0n, reserve: 0n, payout: 0n, closeFee: 0n, refund: 12_000_000n });
    expect(pool.refundsPaid).toBe("12000000");
  });
});
