import { afterEach, describe, expect, it, vi } from "vitest";
import { lazyDataSource } from "./lazy-source";
import { PaperDataSource } from "./paper/paper-source";
import { deployment } from "./paper/deployment";
import { memoryStorage } from "./paper/paper-state";
import type { FeedCandle, FeedTick, ReferenceFeed } from "../market-data/types";

afterEach(() => vi.restoreAllMocks());

/** A reference feed driven by the test. */
function fakeFeed(): ReferenceFeed & { push(tick: FeedTick): void } {
  const listeners = new Set<(t: FeedTick) => void>();
  const candles: FeedCandle[] = Array.from({ length: 120 }, (_, i) => ({ time: 1_800_000_000 + i * 60, open: 72, high: 72.2, low: 71.8, close: 72 + Math.sin(i) * 0.1, volume: 10 }));
  return {
    label: "test",
    granularities: [60],
    candles: async () => candles,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    push: (tick) => listeners.forEach((l) => l(tick)),
  };
}

const ACCOUNT = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";

describe("render safety (cacheComponents prerender)", () => {
  it("builds nothing until the first call, then reuses one source", async () => {
    const feed = fakeFeed();
    const create = vi.fn(() => new PaperDataSource({ feedFor: () => feed, storage: memoryStorage(), account: () => ACCOUNT }));
    const ds = lazyDataSource("paper", create);
    expect(ds.mode).toBe("paper");
    expect(create).not.toHaveBeenCalled();
    await ds.getPool();
    await ds.getFeed(5);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("PaperDataSource reads no clock and opens no feed until first use", async () => {
    const now = vi.spyOn(Date, "now");
    const feed = fakeFeed();
    const subscribe = vi.spyOn(feed, "subscribe");
    const ds = new PaperDataSource({ feedFor: () => feed, storage: memoryStorage(), account: () => ACCOUNT });
    expect(now).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    await ds.getPool();
    expect(subscribe).toHaveBeenCalledTimes(deployment.markets.length);
  });
});
