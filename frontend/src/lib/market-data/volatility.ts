import { realizedSigmaDailyBps } from "@mulligan/sdk/math";
import type { FeedCandle } from "./types";

/**
 * Paper-mode sigma from real 1-minute candles, with the estimator the backend keeper uses
 * (@mulligan/sdk realizedSigmaDailyBps) and the program's floor, so paper quotes match chain quotes.
 */
export function sigmaFromMinuteCandles(candles: readonly FeedCandle[], floorBps: number, fallbackBps: number): number {
  const measured = realizedSigmaDailyBps(candles.map((c) => ({ minute: c.time, close: c.close })));
  return clampSigmaBps(measured, floorBps, fallbackBps);
}

export function clampSigmaBps(measured: number | null, floorBps: number, fallbackBps: number): number {
  return Math.max(floorBps, measured ?? fallbackBps);
}
