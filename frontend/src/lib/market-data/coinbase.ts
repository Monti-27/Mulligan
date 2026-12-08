import { z } from "zod";
import type { FeedCandle, FeedTick, ReferenceFeed } from "./types";

/**
 * Coinbase Exchange public market data (no key). REST candles are served with
 * `Access-Control-Allow-Origin: *`; the websocket ticker channel is public.
 * Docs: https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles
 */
const REST = "https://api.exchange.coinbase.com";
const WS = "wss://ws-feed.exchange.coinbase.com";
const GRANULARITIES = [60, 300, 900, 3600, 21600, 86400] as const;
const MAX_CANDLES = 300;

/** [time, low, high, open, close, volume], newest first. */
const CandlesResponse = z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]));

const num = z.coerce.number().finite();
const TickerMessage = z.object({
  type: z.literal("ticker"),
  product_id: z.string(),
  price: num.positive(),
  best_bid: num.optional(),
  best_ask: num.optional(),
  time: z.string().optional(),
});

export class CoinbaseFeed implements ReferenceFeed {
  readonly label: string;
  readonly granularities = GRANULARITIES;

  constructor(private readonly product: string) {
    this.label = `Coinbase ${product}`;
  }

  async candles(granularityS: number, limit = MAX_CANDLES, signal?: AbortSignal): Promise<FeedCandle[]> {
    if (!GRANULARITIES.includes(granularityS as (typeof GRANULARITIES)[number])) {
      throw new Error(`Coinbase has no ${granularityS}s candles`);
    }
    const res = await fetch(`${REST}/products/${encodeURIComponent(this.product)}/candles?granularity=${granularityS}`, {
      headers: { Accept: "application/json" },
      signal,
    });
    if (!res.ok) throw new Error(`Coinbase candles ${res.status}`);
    const rows = CandlesResponse.parse(await res.json());
    return rows
      .slice(0, Math.min(limit, MAX_CANDLES))
      .map(([time, low, high, open, close, volume]) => ({ time, low, high, open, close, volume }))
      .reverse();
  }

  subscribe(onTick: (tick: FeedTick) => void): () => void {
    return tickerHub(this.product).add(onTick);
  }
}

// ---------- one shared, self-healing socket per product ----------

type Listener = (tick: FeedTick) => void;

interface Hub {
  add(listener: Listener): () => void;
}

const hubs = new Map<string, Hub>();

function tickerHub(product: string): Hub {
  let hub = hubs.get(product);
  if (!hub) {
    hub = createHub(product);
    hubs.set(product, hub);
  }
  return hub;
}

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/** Keep the socket a moment after the last listener leaves, so route changes don't reconnect. */
const IDLE_CLOSE_MS = 5_000;
/** Coinbase ticks many times a second on SOL; silence this long means a dead socket. */
const STALE_MS = 20_000;

function createHub(product: string): Hub {
  const listeners = new Set<Listener>();
  let socket: WebSocket | null = null;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let staleTimer: ReturnType<typeof setTimeout> | null = null;

  const armStale = () => {
    if (staleTimer) clearTimeout(staleTimer);
    staleTimer = setTimeout(() => socket?.close(), STALE_MS);
  };

  const connect = () => {
    if (socket || listeners.size === 0) return;
    const ws = new WebSocket(WS);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      ws.send(JSON.stringify({ type: "subscribe", product_ids: [product], channels: ["ticker"] }));
      armStale();
    };
    ws.onmessage = (event) => {
      armStale();
      let raw: unknown;
      try {
        raw = JSON.parse(String(event.data));
      } catch {
        return;
      }
      const parsed = TickerMessage.safeParse(raw);
      if (!parsed.success || parsed.data.product_id !== product) return;
      const m = parsed.data;
      const parsedTime = m.time ? Date.parse(m.time) : Number.NaN;
      const tick: FeedTick = {
        price: m.price,
        bid: m.best_bid ?? null,
        ask: m.best_ask ?? null,
        time: Math.floor((Number.isFinite(parsedTime) ? parsedTime : Date.now()) / 1000),
      };
      for (const l of listeners) l(tick);
    };
    ws.onclose = () => {
      if (staleTimer) clearTimeout(staleTimer);
      socket = null;
      if (listeners.size === 0) return;
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)] ?? 30_000;
      attempt += 1;
      retryTimer = setTimeout(connect, delay);
    };
    ws.onerror = () => ws.close();
  };

  return {
    add(listener) {
      listeners.add(listener);
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      connect();
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        idleTimer = setTimeout(() => {
          if (listeners.size > 0) return;
          if (retryTimer) clearTimeout(retryTimer);
          socket?.close();
          socket = null;
        }, IDLE_CLOSE_MS);
      };
    },
  };
}
