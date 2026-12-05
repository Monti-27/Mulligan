import type { StreamEvent } from "@mulligan/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEventSource } from "../../test-utils/fake-event-source";
import { OTHER, OWNER, position, tick } from "../../test-utils/fixtures";
import { StreamClient, parseStreamMessage } from "./stream-client";

function client() {
  return new StreamClient({
    url: (channels) => `https://api.test/stream?channels=${channels.join(",")}`,
    createEventSource: (url) => new FakeEventSource(url),
    backoff: { initialMs: 100, maxMs: 400 },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.reset();
});
afterEach(() => vi.useRealTimers());

describe("StreamClient", () => {
  it("opens one connection with the union of channels from a burst of subscribers", async () => {
    const stream = client();
    stream.subscribe(["price:SOL"], () => {});
    stream.subscribe(["feed", "price:SOL"], () => {});
    stream.subscribe([`positions:${OWNER}`], () => {});
    await vi.runOnlyPendingTimersAsync();
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(FakeEventSource.instances[0]?.channels).toEqual(["feed", `positions:${OWNER}`, "price:SOL"]);
  });

  it("dispatches validated events only to listeners of the event's channel", async () => {
    const stream = client();
    const prices: StreamEvent[] = [];
    const mine: StreamEvent[] = [];
    stream.subscribe(["price:SOL"], (e) => prices.push(e));
    stream.subscribe([`positions:${OWNER}`], (e) => mine.push(e));
    await vi.runOnlyPendingTimersAsync();
    const source = FakeEventSource.open()[0]!;

    source.emit("price", { type: "price", data: tick("14235000000") });
    source.emit("position", { type: "position", data: position() });
    source.emit("position", { type: "position", data: position(OTHER) });
    source.emit("price", { type: "price", data: { symbol: "SOL" } });
    source.emit("price", "not json");

    expect(prices.map((e) => e.type)).toEqual(["price"]);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.type === "position" && mine[0].data.owner).toBe(OWNER);
  });

  it("reconnects after errors with exponential backoff and the current union", async () => {
    const stream = client();
    const offPrice = stream.subscribe(["price:SOL"], () => {});
    await vi.runOnlyPendingTimersAsync();
    const first = FakeEventSource.open()[0]!;

    first.emit("error");
    expect(first.closed).toBe(true);
    stream.subscribe(["pool"], () => {});
    offPrice();
    // The union changes during the outage: the client reconnects at once with the new set.
    await vi.advanceTimersByTimeAsync(0);
    const second = FakeEventSource.open()[0]!;
    expect(second.channels).toEqual(["pool"]);

    second.emit("error");
    await vi.advanceTimersByTimeAsync(199);
    expect(FakeEventSource.open()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    const third = FakeEventSource.open()[0]!;
    expect(third.channels).toEqual(["pool"]);

    third.emit("error");
    await vi.advanceTimersByTimeAsync(399);
    expect(FakeEventSource.open()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    const fourth = FakeEventSource.open()[0]!;

    fourth.emit("open");
    fourth.emit("error");
    await vi.advanceTimersByTimeAsync(100);
    expect(FakeEventSource.open()[0]?.channels).toEqual(["pool"]);
  });

  it("closes the connection when the last listener leaves and ignores invalid channels", async () => {
    const stream = client();
    const off = stream.subscribe(["price:SOL", "positions:not-an-address"], () => {});
    await vi.runOnlyPendingTimersAsync();
    expect(FakeEventSource.instances[0]?.channels).toEqual(["price:SOL"]);
    off();
    await vi.runOnlyPendingTimersAsync();
    expect(FakeEventSource.open()).toHaveLength(0);
  });

  it("does not reconnect when an unsubscribe and resubscribe leave the union unchanged", async () => {
    const stream = client();
    const off = stream.subscribe(["feed"], () => {});
    await vi.runOnlyPendingTimersAsync();
    off();
    stream.subscribe(["feed"], () => {});
    await vi.runOnlyPendingTimersAsync();
    expect(FakeEventSource.instances).toHaveLength(1);
  });
});

describe("parseStreamMessage", () => {
  it("accepts a full StreamEvent or a bare payload under a named event", () => {
    const data = tick("100");
    expect(parseStreamMessage("price", JSON.stringify({ type: "price", data }))).toEqual({ type: "price", data });
    expect(parseStreamMessage("price", JSON.stringify(data))).toEqual({ type: "price", data });
    expect(parseStreamMessage(null, JSON.stringify(data))).toBeNull();
  });
});
