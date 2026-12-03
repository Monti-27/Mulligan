import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  lpAmountForWithdraw,
  lpSharesForDeposit,
  withdrawKeepsUtilization,
} from "../src/pool-math.js";
import {
  closePayout,
  feeFor,
  isLiquidatable,
  liquidationPriceE8,
  maxMulliganPremium,
  normalizePriceE8,
  pnlFor,
  sizeUsd,
  sqrtDayFraction1e6,
  mulliganPayout,
  mulliganPremium,
} from "../src/pricing.js";

/** Shared with the program's Rust tests (A1 owns program/tests/fixtures/pricing.json). */
type Side = "long" | "short";
interface Fixtures {
  size: { collateral: string; leverageX10: number; expected: string }[];
  fee: { size: string; bps: number; expected: string }[];
  sqrtDayFraction: { seconds: number; expected: string }[];
  premium: { size: string; sigmaDailyBps: number; seconds: number; sqrtDayFraction1e6: string; mulliganMarkupBps: number; expected: string }[];
  maxPremium: (Fixtures["premium"][number] & { sigmaMaxStepBps: number })[];
  pnl: { side: Side; size: string; entryE8: string; exitE8: string; maxProfitBps: number; expectedUncapped: string; expected: string }[];
  closePayout: { collateral: string; pnl: string; closeFee: string; expected: string }[];
  mulliganPayout: { collateral: string; pnl: string; mulliganCap: string; closeFee: string; expectedRefund: string; expectedPayout: string }[];
  liquidation: {
    side: Side;
    collateral: string;
    size: string;
    entryE8: string;
    markE8: string;
    closeFeeBps: number;
    maintenanceBps: number;
    maxProfitBps: number;
    pnl: string;
    closeFee: string;
    expected: boolean;
  }[];
  normalizePrice: { price: string; exponent: number; expected: string | null }[];
  lpDeposit: { amount: string; supply: string; totalAssets: string; expected: string }[];
  lpWithdraw: {
    shares: string;
    supply: string;
    totalAssets: string;
    reserved: string;
    maxUtilizationBps: number;
    expectedAmount: string;
    allowed: boolean;
  }[];
}

const fixtures = JSON.parse(
  readFileSync(new URL("../../../program/tests/fixtures/pricing.json", import.meta.url), "utf8"),
) as Fixtures;
const big = BigInt;
const cases = <T>(list: T[]) => list.map((c, i) => [i, c] as const);

describe("program fixtures (program/tests/fixtures/pricing.json)", () => {
  it.each(cases(fixtures.size))("size %i", (_, c) => {
    expect(sizeUsd(big(c.collateral), c.leverageX10)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.fee))("fee %i", (_, c) => {
    expect(feeFor(big(c.size), c.bps)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.sqrtDayFraction))("sqrtDayFraction %i", (_, c) => {
    expect(sqrtDayFraction1e6(c.seconds)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.premium))("premium %i", (_, c) => {
    expect(sqrtDayFraction1e6(c.seconds)).toBe(big(c.sqrtDayFraction1e6));
    const input = { size: big(c.size), sigmaDailyBps: c.sigmaDailyBps, sqrtDayFraction1e6: big(c.sqrtDayFraction1e6), mulliganMarkupBps: c.mulliganMarkupBps };
    expect(mulliganPremium(input)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.maxPremium))("maxPremium %i", (_, c) => {
    const input = { size: big(c.size), sigmaDailyBps: c.sigmaDailyBps, sigmaMaxStepBps: c.sigmaMaxStepBps, sqrtDayFraction1e6: big(c.sqrtDayFraction1e6), mulliganMarkupBps: c.mulliganMarkupBps };
    expect(maxMulliganPremium(input)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.pnl))("pnl %i", (_, c) => {
    expect(pnlFor(c.side, big(c.size), big(c.entryE8), big(c.exitE8))).toBe(big(c.expectedUncapped));
    expect(pnlFor(c.side, big(c.size), big(c.entryE8), big(c.exitE8), c.maxProfitBps)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.closePayout))("closePayout %i", (_, c) => {
    expect(closePayout({ collateral: big(c.collateral), pnl: big(c.pnl), closeFee: big(c.closeFee) })).toBe(big(c.expected));
  });

  it.each(cases(fixtures.mulliganPayout))("mulliganPayout %i", (_, c) => {
    const result = mulliganPayout({ collateral: big(c.collateral), pnl: big(c.pnl), mulliganCap: big(c.mulliganCap), closeFee: big(c.closeFee) });
    expect(result).toEqual({ refund: big(c.expectedRefund), payout: big(c.expectedPayout) });
  });

  it.each(cases(fixtures.liquidation))("liquidation %i", (_, c) => {
    const size = big(c.size);
    const pnl = pnlFor(c.side, size, big(c.entryE8), big(c.markE8), c.maxProfitBps);
    expect(pnl).toBe(big(c.pnl));
    expect(feeFor(size, c.closeFeeBps)).toBe(big(c.closeFee));
    const position = { collateral: big(c.collateral), size, closeFeeBps: c.closeFeeBps, maintenanceBps: c.maintenanceBps };
    expect(isLiquidatable({ ...position, pnl })).toBe(c.expected);
    // The displayed liquidation price agrees with the program's condition at this mark.
    const liq = liquidationPriceE8({ ...position, side: c.side, entryE8: big(c.entryE8) });
    expect(c.side === "long" ? big(c.markE8) <= liq : big(c.markE8) >= liq).toBe(c.expected);
  });

  it.each(cases(fixtures.normalizePrice))("normalizePrice %i", (_, c) => {
    if (c.expected === null) expect(() => normalizePriceE8(big(c.price), c.exponent)).toThrow(RangeError);
    else expect(normalizePriceE8(big(c.price), c.exponent)).toBe(big(c.expected));
  });

  it.each(cases(fixtures.lpDeposit))("lpDeposit %i", (_, c) => {
    expect(lpSharesForDeposit({ amount: big(c.amount), supply: big(c.supply), totalAssets: big(c.totalAssets) })).toBe(big(c.expected));
  });

  it.each(cases(fixtures.lpWithdraw))("lpWithdraw %i", (_, c) => {
    const amount = lpAmountForWithdraw({ shares: big(c.shares), supply: big(c.supply), totalAssets: big(c.totalAssets) });
    expect(amount).toBe(big(c.expectedAmount));
    const pool = { totalAssets: big(c.totalAssets), amount, reserved: big(c.reserved), maxUtilizationBps: c.maxUtilizationBps };
    expect(withdrawKeepsUtilization(pool)).toBe(c.allowed);
  });
});
