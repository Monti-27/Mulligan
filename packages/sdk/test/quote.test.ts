import type { Market, PublicConfig } from "@mulligan/schemas";
import { describe, expect, it } from "vitest";
import { QuoteInputError, liquidationPriceE8, quote } from "../src/pricing.js";

const config: PublicConfig = {
  openFeeBps: 6,
  closeFeeBps: 6,
  protocolShareBps: 2500,
  mulliganMarkupBps: 18_000,
  maxPriceAgeS: 10,
  maxFillDelayS: 10,
  cancelAfterS: 30,
  maxConfBps: 50,
  faucetAmount: "1000000000",
  faucetCooldownS: 86_400,
  paused: false,
};

const market: Market = {
  address: "So11111111111111111111111111111111111111112",
  symbol: "SOL",
  feedId: `0x${"ef".repeat(32)}`,
  sigmaDailyBps: 331,
  sigmaUpdatedAt: 0,
  longOi: "0",
  shortOi: "0",
  maxOiBps: 2500,
  maxPositionUsd: "10000000000",
  minCollateral: "1000000",
  minLeverageX10: 20,
  maxLeverageX10: 200,
  maintenanceBps: 50,
  maxProfitBps: 10_000,
  mulliganWindows: [
    { index: 0, seconds: 600, enabled: true },
    { index: 1, seconds: 3600, enabled: false },
  ],
  markPriceE8: "14235000000",
};

const base = { market, config, side: "long" as const, collateral: 100_000_000n, leverageX10: 100, markE8: 14_235_000_000n };

describe("quote", () => {
  it("prices a $1,000 position with the 10-minute mulligan", () => {
    const q = quote({ ...base, mulliganWindowIndex: 0 });
    expect(q).toEqual({
      sizeUsd: "1000000000",
      openFee: "600000",
      closeFeeEstimate: "600000",
      mulliganPremium: "1980741",
      mulliganCap: "100000000",
      mulliganWindowSeconds: 600,
      entryPriceEstimateE8: "14235000000",
      liquidationPriceE8: String(
        liquidationPriceE8({ side: "long", collateral: 100_000_000n, size: 1_000_000_000n, entryE8: 14_235_000_000n, closeFeeBps: 6, maintenanceBps: 50 }),
      ),
      totalCost: String(100_000_000 + 600_000 + 1_980_741),
      sigmaDailyBps: 331,
    });
  });

  it("charges nothing for no mulligan", () => {
    const q = quote({ ...base, mulliganWindowIndex: null });
    expect([q.mulliganPremium, q.mulliganCap, q.mulliganWindowSeconds, q.totalCost]).toEqual(["0", "0", null, "100600000"]);
  });

  it("explains rejections in plain words", () => {
    const message = (patch: Partial<Parameters<typeof quote>[0]>) => {
      try {
        quote({ ...base, mulliganWindowIndex: null, ...patch });
      } catch (error) {
        return (error as QuoteInputError).message;
      }
      return null;
    };
    expect(message({ collateral: 999_999n })).toBe("Minimum collateral is $1.00");
    expect(message({ collateral: 600_000_000n, leverageX10: 200 })).toBe("Maximum position size is $10,000.00");
    expect(message({ leverageX10: 201 })).toBe("Leverage must be 2x to 20x");
    expect(message({ market: { ...market, minLeverageX10: 15 }, leverageX10: 12 })).toBe("Leverage must be 1.5x to 20x");
  });

  it.each([
    [{ mulliganWindowIndex: 1 }, "MulliganWindowDisabled"],
    [{ mulliganWindowIndex: 3 }, "MulliganWindowDisabled"],
    [{ mulliganWindowIndex: null, leverageX10: 201 }, "LeverageOutOfRange"],
    [{ mulliganWindowIndex: null, leverageX10: 19 }, "LeverageOutOfRange"],
    [{ mulliganWindowIndex: null, collateral: 999_999n }, "CollateralTooSmall"],
    [{ mulliganWindowIndex: null, collateral: 600_000_000n, leverageX10: 200 }, "PositionTooLarge"],
    [{ mulliganWindowIndex: null, markE8: 0n }, "InvalidPrice"],
    [{ mulliganWindowIndex: null, config: { ...config, paused: true } }, "Paused"],
  ] as const)("rejects %o with %s", (patch, code) => {
    expect(() => quote({ ...base, ...patch })).toThrow(QuoteInputError);
    try {
      quote({ ...base, ...patch });
    } catch (error) {
      expect((error as QuoteInputError).code).toBe(code);
    }
  });
});
