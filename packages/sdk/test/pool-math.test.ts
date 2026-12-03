import { describe, expect, it } from "vitest";
import {
  lpAmountForWithdraw,
  lpSharesForDeposit,
  oiAllows,
  splitProtocolShare,
  utilizationAllows,
  withdrawKeepsUtilization,
} from "../src/pool-math.js";

describe("pool math", () => {
  it("mints 1:1 into an empty pool and pro rata after", () => {
    expect(lpSharesForDeposit({ amount: 500n, supply: 0n, totalAssets: 0n })).toBe(500n);
    expect(lpSharesForDeposit({ amount: 100n, supply: 1_000n, totalAssets: 1_100n })).toBe(90n);
    expect(lpAmountForWithdraw({ shares: 90n, supply: 1_000n, totalAssets: 1_100n })).toBe(99n);
  });

  it("guards utilization on withdraw", () => {
    const pool = { totalAssets: 1_000n, reserved: 400n, maxUtilizationBps: 8_000 };
    expect(withdrawKeepsUtilization({ ...pool, amount: 500n })).toBe(true);
    expect(withdrawKeepsUtilization({ ...pool, amount: 501n })).toBe(false);
  });

  it("rounds the protocol share up", () => {
    expect(splitProtocolShare(1_001n, 2_500)).toEqual({ protocol: 251n, pool: 750n });
    expect(splitProtocolShare(1n, 2_500)).toEqual({ protocol: 1n, pool: 0n });
    expect(splitProtocolShare(7n, 0)).toEqual({ protocol: 0n, pool: 7n });
    expect(splitProtocolShare(7n, 20_000)).toEqual({ protocol: 7n, pool: 0n });
  });

  it("checks OI and utilization caps inclusively", () => {
    expect(oiAllows({ sideOi: 200n, size: 50n, totalAssets: 1_000n, maxOiBps: 2_500 })).toBe(true);
    expect(oiAllows({ sideOi: 200n, size: 51n, totalAssets: 1_000n, maxOiBps: 2_500 })).toBe(false);
    expect(utilizationAllows({ reserved: 700n, reserve: 100n, totalAssets: 1_000n, maxUtilizationBps: 8_000 })).toBe(true);
    expect(utilizationAllows({ reserved: 700n, reserve: 101n, totalAssets: 1_000n, maxUtilizationBps: 8_000 })).toBe(false);
  });
});
