import { describe, expect, it } from "vitest";
import {
  closePayout,
  feeFor,
  isLiquidatable,
  liquidationPriceE8,
  maxMulliganPremium,
  normalizePriceE8,
  pnlFor,
  reserveFor,
  sizeUsd,
  sqrtDayFraction1e6,
  mulliganPayout,
  mulliganPremium,
} from "../src/pricing.js";

describe("SPEC 3.4 check value", () => {
  it("prices a $1,000 10-minute mulligan at sigma 331 and markup 18000", () => {
    const sqrt = sqrtDayFraction1e6(600);
    expect(sqrt).toBe(83_333n);
    // t1 = 1e9 * 3_989_423 * 331 * 83_333 = 110_041_144_250_329e9; t2 = 1_100_411_442_504.
    expect(mulliganPremium({ size: 1_000_000_000n, sigmaDailyBps: 331, sqrtDayFraction1e6: sqrt, mulliganMarkupBps: 18_000 })).toBe(
      1_980_741n,
    );
  });
});

describe("rounding", () => {
  it("floors size and rounds fees up", () => {
    expect(sizeUsd(1_000_001n, 15)).toBe(1_500_001n);
    expect(sizeUsd(3n, 15)).toBe(4n);
    expect(feeFor(1_000_000n, 6)).toBe(600n);
    expect(feeFor(1_000_001n, 6)).toBe(601n);
    expect(feeFor(0n, 6)).toBe(0n);
  });

  it("computes sqrt day fractions exactly", () => {
    expect(sqrtDayFraction1e6(3600)).toBe(204_124n);
    expect(sqrtDayFraction1e6(86_400)).toBe(1_000_000n);
    expect(sqrtDayFraction1e6(21_600)).toBe(500_000n);
    expect(() => sqrtDayFraction1e6(1.5)).toThrow(RangeError);
  });

  it("rounds pnl toward negative infinity for both sides", () => {
    // size 1e9 at entry 3e10: one e8 unit of move is 1/30 of a base unit.
    expect(pnlFor("long", 1_000_000_000n, 30_000_000_000n, 29_999_999_999n)).toBe(-1n);
    expect(pnlFor("long", 1_000_000_000n, 30_000_000_000n, 30_000_000_001n)).toBe(0n);
    expect(pnlFor("short", 1_000_000_000n, 30_000_000_000n, 30_000_000_001n)).toBe(-1n);
    expect(pnlFor("short", 1_000_000_000n, 30_000_000_000n, 29_999_999_999n)).toBe(0n);
    expect(pnlFor("long", 1_000_000_000n, 30_000_000_000n, 27_000_000_000n)).toBe(-100_000_000n);
  });

  it("caps profit only when maxProfitBps is given", () => {
    expect(pnlFor("long", 1_000_000n, 100n, 300n)).toBe(2_000_000n);
    expect(pnlFor("long", 1_000_000n, 100n, 300n, 10_000)).toBe(1_000_000n);
    expect(pnlFor("long", 1_000_000n, 100n, 50n, 10_000)).toBe(-500_000n);
  });

  it("adds the stepped sigma for the max premium", () => {
    const base = { size: 1_000_000_000n, sqrtDayFraction1e6: 83_333n, mulliganMarkupBps: 18_000 };
    // 331 + ceil(331 * 1000 / 10000) = 331 + 34 = 365.
    expect(maxMulliganPremium({ ...base, sigmaDailyBps: 331, sigmaMaxStepBps: 1000 })).toBe(
      mulliganPremium({ ...base, sigmaDailyBps: 365 }),
    );
  });
});

describe("settlement", () => {
  it("refunds a loss up to the cap and never pays below zero", () => {
    expect(mulliganPayout({ collateral: 100n, pnl: -40n, mulliganCap: 100n, closeFee: 1n })).toEqual({ refund: 40n, payout: 99n });
    expect(mulliganPayout({ collateral: 100n, pnl: -250n, mulliganCap: 100n, closeFee: 1n })).toEqual({ refund: 100n, payout: 0n });
    expect(mulliganPayout({ collateral: 100n, pnl: 30n, mulliganCap: 100n, closeFee: 1n })).toEqual({ refund: 0n, payout: 129n });
    expect(closePayout({ collateral: 100n, pnl: -120n, closeFee: 1n })).toBe(0n);
  });

  it("reserves max profit plus the mulligan cap", () => {
    expect(reserveFor({ size: 1_000n, maxProfitBps: 5_000, mulliganCap: 100n })).toBe(600n);
    expect(reserveFor({ size: 1_000n, maxProfitBps: 5_000, mulliganCap: 0n })).toBe(500n);
  });
});

describe("liquidation price", () => {
  const base = { collateral: 100_000_000n, size: 1_000_000_000n, closeFeeBps: 6, maintenanceBps: 50 };

  it("matches a hand-computed long boundary", () => {
    expect(liquidationPriceE8({ ...base, side: "long", entryE8: 10_000_000_000n })).toBe(9_056_000_009n);
  });

  it("is the exact boundary of isLiquidatable for random trades", () => {
    let seed = 12345;
    const rand = (n: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed % n;
    };
    for (let i = 0; i < 400; i++) {
      const collateral = BigInt(1_000_000 + rand(500_000_000));
      const leverageX10 = 20 + rand(181);
      const size = sizeUsd(collateral, leverageX10);
      const entryE8 = BigInt(1_000_000_000 + rand(2_000_000_000)) * 10n;
      const side = rand(2) === 0 ? "long" : "short";
      const input = { side, collateral, size, entryE8, closeFeeBps: 6, maintenanceBps: 50 + rand(100) } as const;
      const liq = liquidationPriceE8(input);
      const at = (price: bigint) =>
        isLiquidatable({ ...input, pnl: pnlFor(side, size, entryE8, price) });
      expect(at(liq)).toBe(true);
      expect(at(side === "long" ? liq + 1n : liq - 1n)).toBe(false);
    }
  });
});

describe("normalizePriceE8", () => {
  it("scales Pyth exponents to 8 decimals with floor", () => {
    expect(normalizePriceE8(14_235_000_000n, -8)).toBe(14_235_000_000n);
    expect(normalizePriceE8(1_423_599_999_999n, -10)).toBe(14_235_999_999n);
    expect(normalizePriceE8(14_235n, -2)).toBe(14_235_000_000n);
    // Same cases as the program's math/price.rs tests.
    expect(normalizePriceE8(1_451_234_567_891n, -10)).toBe(14_512_345_678n);
    expect(normalizePriceE8(145n, 0)).toBe(14_500_000_000n);
    expect(normalizePriceE8(3n, 2)).toBe(30_000_000_000n);
    expect(normalizePriceE8(199n, -10)).toBe(1n);
  });

  it("rejects non-positive results", () => {
    expect(() => normalizePriceE8(0n, -8)).toThrow(/InvalidPrice/);
    expect(() => normalizePriceE8(-5n, -8)).toThrow(/InvalidPrice/);
    expect(() => normalizePriceE8(1n, -9)).toThrow(/InvalidPrice/);
    expect(() => normalizePriceE8(2n ** 63n, 0)).toThrow(/MathOverflow/);
  });
});
