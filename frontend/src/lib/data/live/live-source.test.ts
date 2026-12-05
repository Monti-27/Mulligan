import type { MarketsResponse, StreamEvent } from "@mulligan/schemas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../api/api-client";
import { FakeEventSource } from "../../test-utils/fake-event-source";
import { OWNER, position, tick, unsignedTx } from "../../test-utils/fixtures";
import type { TxSigner } from "../source";
import { LiveDataSource } from "./live-source";

const SUBMITTED = { signature: "5".repeat(88), status: "submitted" as const };

function marketsResponse(markPriceE8: string | null): MarketsResponse {
  return {
    config: {
      openFeeBps: 6,
      closeFeeBps: 6,
      protocolShareBps: 2500,
      mulliganMarkupBps: 18000,
      maxPriceAgeS: 10,
      maxFillDelayS: 10,
      cancelAfterS: 30,
      maxConfBps: 50,
      faucetAmount: "1000000000",
      faucetCooldownS: 86400,
      paused: false,
    },
    markets: [
      {
        address: OWNER,
        symbol: "SOL",
        feedId: `0x${"ab".repeat(32)}`,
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
        maxProfitBps: 10000,
        mulliganWindows: [{ index: 0, seconds: 600, enabled: true }],
        markPriceE8,
      },
    ],
  };
}

/** ApiClient double: answers per route name and records each call's input. */
function fakeApi(responses: Record<string, unknown>) {
  const calls: { name: string; input: unknown }[] = [];
  const api = {
    call: vi.fn(async (name: string, input?: unknown) => {
      calls.push({ name, input });
      if (!(name in responses)) throw new Error(`unexpected call ${name}`);
      return responses[name];
    }),
  } as unknown as ApiClient;
  return { api, calls };
}

function signer(kind: TxSigner["kind"]): TxSigner & { signMessage: ReturnType<typeof vi.fn>; signTransaction: ReturnType<typeof vi.fn> } {
  return {
    wallet: OWNER,
    kind,
    signMessage: vi.fn(async () => new Uint8Array(64).fill(1)),
    signTransaction: vi.fn(async (tx: Uint8Array) => new Uint8Array([...tx, 9])),
  };
}

function source(api: ApiClient) {
  return new LiveDataSource({ api, apiUrl: "https://api.test/", createEventSource: (url) => new FakeEventSource(url) });
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.reset();
});
afterEach(() => vi.useRealTimers());

describe("LiveDataSource stream", () => {
  it("multiplexes subscribers onto one EventSource at /stream and dispatches events", async () => {
    const { api } = fakeApi({});
    const ds = source(api);
    const seen: StreamEvent[] = [];
    ds.subscribe(["price:SOL"], (e) => seen.push(e));
    ds.subscribe(["feed"], (e) => seen.push(e));
    await vi.runOnlyPendingTimersAsync();
    const [es] = FakeEventSource.instances;
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(es?.url).toBe("https://api.test/stream?channels=feed%2Cprice%3ASOL");
    es?.emit("price", { type: "price", data: tick("14235000000") });
    expect(seen).toEqual([{ type: "price", data: tick("14235000000") }]);
  });
});

describe("LiveDataSource writes", () => {
  it("opens with an acceptable price from the fresh streamed mark, signing the message (embedded)", async () => {
    vi.setSystemTime(new Date(1_700_000_000_000));
    const { api, calls } = fakeApi({ markets: marketsResponse("1"), open: unsignedTx(), txSubmit: SUBMITTED });
    const ds = source(api);
    ds.subscribe(["price:SOL"], () => {});
    await vi.runOnlyPendingTimersAsync();
    await ds.getMarkets();
    FakeEventSource.instances[0]?.emit("price", { type: "price", data: tick("10000000000", 1_700_000_000) });

    const s = signer("embedded");
    const input = { symbol: "SOL", side: "long", collateral: "100000000", leverageX10: 100, mulliganWindowIndex: 0, slippageBps: 50 } as const;
    await expect(ds.open(input, s)).resolves.toEqual({ signature: SUBMITTED.signature, position: unsignedTx().position });

    expect(calls.find((c) => c.name === "open")?.input).toEqual({
      body: { wallet: OWNER, symbol: "SOL", side: "long", collateral: "100000000", leverageX10: 100, mulliganWindowIndex: 0, acceptablePriceE8: "10050000000" },
    });
    expect([...(s.signMessage.mock.calls[0]?.[0] as Uint8Array)]).toEqual([1, 2, 3]);
    expect(s.signTransaction).not.toHaveBeenCalled();
    // base58 of 64 bytes of 0x01, computed independently.
    const signature = "2AXDGYSE4f2sz7tvMMzyHvUfcoJmxudvdhBcmiUSo6ijwfYmfZYsKRxboQMPh3R4kUhXRVdtSXFXMheka4Rc4P2";
    expect(calls.at(-1)).toEqual({ name: "txSubmit", input: { body: { txId: unsignedTx().txId, signature } } });
  });

  it("falls back to the API mark when no fresh tick exists and signs the wire tx (external)", async () => {
    const { api, calls } = fakeApi({ markets: marketsResponse("20000000000"), position: position(), close: unsignedTx(), txSubmit: SUBMITTED });
    const ds = source(api);
    const s = signer("external");
    await ds.close({ position: position().address, slippageBps: 100 }, s);

    // Long close accepts down to mark * (1 - 1%).
    expect(calls.find((c) => c.name === "close")?.input).toEqual({
      body: { wallet: OWNER, position: position().address, acceptablePriceE8: "19800000000" },
    });
    expect([...(s.signTransaction.mock.calls[0]?.[0] as Uint8Array)]).toEqual([4, 5, 6]);
    expect(s.signMessage).not.toHaveBeenCalled();
    expect(calls.at(-1)?.input).toEqual({ body: { txId: unsignedTx().txId, signedTransaction: "BAUGCQ==" } });
  });

  it("fails with no_price when the backend has no mark yet", async () => {
    const { api } = fakeApi({ markets: marketsResponse(null) });
    const input = { symbol: "SOL", side: "short", collateral: "100000000", leverageX10: 100, mulliganWindowIndex: null, slippageBps: 50 } as const;
    await expect(source(api).open(input, signer("embedded"))).rejects.toMatchObject({ code: "no_price" });
  });
});
