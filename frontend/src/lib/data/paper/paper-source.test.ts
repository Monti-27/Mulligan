import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Position, StreamEvent } from "@mulligan/schemas";
import type { FeedCandle, FeedTick, ReferenceFeed } from "../../market-data/types";
import type { DataSource, TxSigner } from "../source";
import { paperConfig } from "./deployment";
import { PaperDataSource } from "./paper-source";
import { memoryStorage } from "./paper-state";

const ACCOUNT = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const T0 = 1_800_000_000;

function fakeFeed() {
  const listeners = new Set<(t: FeedTick) => void>();
  const candles: FeedCandle[] = Array.from({ length: 200 }, (_, i) => ({
    time: T0 - (200 - i) * 60,
    open: 72,
    high: 72.3,
    low: 71.7,
    close: 72 * (1 + Math.sin(i) * 0.002),
    volume: 5,
  }));
  const feed: ReferenceFeed & { push(price: number, dt: number): void } = {
    label: "test",
    granularities: [60, 300, 900, 3600],
    candles: async () => candles,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    push: (price, dt) => {
      vi.setSystemTime((T0 + dt) * 1000);
      listeners.forEach((l) => l({ price, bid: price - 0.01, ask: price + 0.01, time: T0 + dt }));
    },
  };
  return feed;
}

const signer = {} as TxSigner;

describe("PaperDataSource", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval"] });
    vi.setSystemTime(T0 * 1000);
  });
  afterEach(() => vi.useRealTimers());

  async function setup() {
    const feed = fakeFeed();
    const ds = new PaperDataSource({ feedFor: () => feed, storage: memoryStorage(), account: () => ACCOUNT });
    const events: StreamEvent[] = [];
    ds.subscribe([`positions:${ACCOUNT}`, "price:SOL"], (e) => events.push(e));
    const { markets } = await ds.getMarkets();
    return { ds: ds as DataSource, feed, events, market: markets[0]! };
  }

  const latest = async (ds: DataSource): Promise<Position> => (await ds.getPositions(ACCOUNT))[0]!;

  it("serves the devnet config, a real-feed sigma above the floor, and the seeded pool", async () => {
    const { ds, market } = await setup();
    expect(market.symbol).toBe("SOL");
    expect(market.sigmaDailyBps).toBeGreaterThanOrEqual(250);
    expect(market.mulliganWindows.map((w) => w.seconds)).toEqual([600, 3600]);
    const pool = await ds.getPool();
    expect(pool.totalAssets).toBe("1000000000000");
    const user = await ds.getUser(ACCOUNT);
    expect(user.usdcBalance).toBe(paperConfig.faucetAmount);
  });

  it("fills on the first tick after the request, then an mulligan refunds the loss", async () => {
    const { ds, feed } = await setup();
    const start = BigInt((await ds.getUser(ACCOUNT)).usdcBalance);
    await ds.open({ symbol: "SOL", side: "long", collateral: "100000000", leverageX10: 50, mulliganWindowIndex: 0, slippageBps: 50 }, signer);
    expect((await latest(ds)).status).toBe("pending_open");

    feed.push(72, 1);
    const open = await latest(ds);
    expect(open.status).toBe("open");
    expect(open.mulliganUntil).toBe(T0 + 1 + 600);

    feed.push(70, 30); // -2.8% on a 5x long: about -$13.9
    await ds.mulligan({ position: open.address }, signer);
    feed.push(70, 31);
    const done = await latest(ds);
    expect(done.status).toBe("mulliganed");
    expect(BigInt(done.refund)).toBe(-BigInt(done.pnl));
    const end = BigInt((await ds.getUser(ACCOUNT)).usdcBalance);
    // The trader is out only fees and the premium.
    const cost = start - end;
    expect(cost).toBeGreaterThan(0n);
    expect(cost).toBeLessThan(3_000_000n);
  });

  it("rejects a fill outside the slippage band and returns the escrow", async () => {
    const { ds, feed } = await setup();
    const start = (await ds.getUser(ACCOUNT)).usdcBalance;
    await ds.open({ symbol: "SOL", side: "long", collateral: "50000000", leverageX10: 20, mulliganWindowIndex: null, slippageBps: 10 }, signer);
    feed.push(80, 1);
    const p = await latest(ds);
    expect(p.status).toBe("rejected");
    expect(p.rejectReason).toBe("slippage");
    expect((await ds.getUser(ACCOUNT)).usdcBalance).toBe(start);
  });

  it("turns a liquidation inside the window into an automatic mulligan", async () => {
    const { ds, feed } = await setup();
    await ds.open({ symbol: "SOL", side: "long", collateral: "100000000", leverageX10: 200, mulliganWindowIndex: 0, slippageBps: 50 }, signer);
    feed.push(72, 1);
    feed.push(60, 5);
    const p = await latest(ds);
    expect(p.status).toBe("mulliganed");
    expect(p.refund).toBe("100000000");
  });
});
