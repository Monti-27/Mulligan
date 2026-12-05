import { describe, expect, it } from "vitest";
import type { FeedCandle } from "./types";
import { clampSigmaBps, sigmaFromMinuteCandles } from "./volatility";

const candle = (time: number, close: number): FeedCandle => ({ time, open: close, high: close, low: close, close, volume: 1 });

describe("sigmaFromMinuteCandles", () => {
  it("measures alternating 0.1% minute moves at about 3.8% a day", () => {
    const candles: FeedCandle[] = [];
    let price = 100;
    for (let i = 0; i < 200; i++) {
      candles.push(candle(i * 60, price));
      price *= i % 2 === 0 ? 1.001 : 1 / 1.001;
    }
    const bps = sigmaFromMinuteCandles(candles, 0, 0);
    expect(bps).toBeGreaterThan(370);
    expect(bps).toBeLessThan(385);
  });

  it("applies the program floor to a quiet market", () => {
    const flat = Array.from({ length: 60 }, (_, i) => candle(i * 60, 72));
    expect(sigmaFromMinuteCandles(flat, 250, 331)).toBe(250);
  });
});

describe("clampSigmaBps", () => {
  it("falls back when there is no estimate", () => {
    expect(clampSigmaBps(null, 250, 331)).toBe(331);
    expect(clampSigmaBps(410, 250, 331)).toBe(410);
  });
});
