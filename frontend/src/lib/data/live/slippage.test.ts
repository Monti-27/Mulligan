import { describe, expect, it } from "vitest";
import { acceptablePriceE8 } from "./slippage";

describe("acceptablePriceE8", () => {
  const mark = 14_235_000_001n;
  it("moves against the trader by slippageBps, rounding toward the mark", () => {
    expect(acceptablePriceE8(mark, "long", "open", 50)).toBe(14_306_175_001n); // floor(mark * 1.005)
    expect(acceptablePriceE8(mark, "short", "close", 50)).toBe(14_306_175_001n);
    expect(acceptablePriceE8(mark, "short", "open", 50)).toBe(14_163_825_001n); // ceil(mark * 0.995)
    expect(acceptablePriceE8(mark, "long", "close", 50)).toBe(14_163_825_001n);
    expect(acceptablePriceE8(mark, "long", "open", 0)).toBe(mark);
  });

  it("rejects out-of-range slippage", () => {
    expect(() => acceptablePriceE8(mark, "long", "open", -1)).toThrow(RangeError);
    expect(() => acceptablePriceE8(mark, "long", "open", 10_000)).toThrow(RangeError);
    expect(() => acceptablePriceE8(mark, "long", "open", 1.5)).toThrow(RangeError);
  });
});
