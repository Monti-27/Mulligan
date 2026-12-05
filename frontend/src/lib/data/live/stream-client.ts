import { StreamChannel, StreamEvent, type StreamEventType } from "@mulligan/schemas";

/**
 * Owner: A5. One multiplexed EventSource on GET /stream?channels=... for every subscriber.
 * The connection always carries the union of active channels; it reopens when that union
 * changes and reconnects with exponential backoff after errors.
 */

export interface EventSourceLike {
  addEventListener(type: string, listener: (event: MessageEvent) => void): void;
  close(): void;
}

export type EventSourceFactory = (url: string) => EventSourceLike;

export interface BackoffOptions {
  initialMs: number;
  maxMs: number;
}

export interface StreamClientOptions {
  /** Builds the stream URL for a sorted channel list. */
  url: (channels: string[]) => string;
  createEventSource?: EventSourceFactory;
  backoff?: BackoffOptions;
}

type Listener = { channels: ReadonlySet<string>; onEvent: (event: StreamEvent) => void };

const EVENT_TYPES: readonly StreamEventType[] = ["price", "position", "feed", "pool", "tx"];
const DEFAULT_BACKOFF: BackoffOptions = { initialMs: 1_000, maxMs: 30_000 };

/** Channel an event is routed on (stream.ts routing rules). */
export function channelOf(event: StreamEvent): string {
  switch (event.type) {
    case "price":
      return `price:${event.data.symbol}`;
    case "position":
      return `positions:${event.data.owner}`;
    case "tx":
      return `positions:${event.data.wallet}`;
    case "feed":
      return "feed";
    case "pool":
      return "pool";
  }
}

/** Accepts `data: <StreamEvent>` and, leniently, `event: <type>` + `data: <payload>`. */
export function parseStreamMessage(eventName: string | null, raw: unknown): StreamEvent | null {
  if (typeof raw !== "string") return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const direct = StreamEvent.safeParse(json);
  if (direct.success) return direct.data;
  if (eventName === null) return null;
  const wrapped = StreamEvent.safeParse({ type: eventName, data: json });
  return wrapped.success ? wrapped.data : null;
}

export class StreamClient {
  private readonly listeners = new Set<Listener>();
  private readonly createEventSource: EventSourceFactory;
  private readonly backoff: BackoffOptions;
  private source: EventSourceLike | null = null;
  private connectedKey = "";
  private attempt = 0;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: StreamClientOptions) {
    this.createEventSource = options.createEventSource ?? ((url) => new EventSource(url));
    this.backoff = options.backoff ?? DEFAULT_BACKOFF;
  }

  subscribe(channels: readonly string[], onEvent: (event: StreamEvent) => void): () => void {
    const valid = channels.filter((c) => StreamChannel.safeParse(c).success);
    const listener: Listener = { channels: new Set(valid), onEvent };
    this.listeners.add(listener);
    this.scheduleSync();
    return () => {
      this.listeners.delete(listener);
      this.scheduleSync();
    };
  }

  /** Sorted union of every listener's channels. */
  activeChannels(): string[] {
    const all = new Set<string>();
    for (const l of this.listeners) for (const c of l.channels) all.add(c);
    return [...all].sort();
  }

  /** Coalesces a burst of subscribe/unsubscribe calls (e.g. one render) into one reconnect. */
  private scheduleSync(): void {
    if (this.syncTimer !== null) return;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.sync();
    }, 0);
  }

  private sync(): void {
    const channels = this.activeChannels();
    const key = channels.join(",");
    const live = this.source !== null || this.retryTimer !== null;
    if (key === this.connectedKey && live) return;
    this.disconnect();
    if (key === "") {
      this.attempt = 0;
      return;
    }
    this.connect(channels);
  }

  private connect(channels: string[]): void {
    this.connectedKey = channels.join(",");
    const source = this.createEventSource(this.options.url(channels));
    this.source = source;
    source.addEventListener("open", () => {
      if (this.source === source) this.attempt = 0;
    });
    source.addEventListener("error", () => {
      if (this.source === source) this.scheduleRetry();
    });
    for (const type of EVENT_TYPES) source.addEventListener(type, (e) => this.dispatch(type, e.data));
    source.addEventListener("message", (e) => this.dispatch(null, e.data));
  }

  private scheduleRetry(): void {
    this.source?.close();
    this.source = null;
    const delay = Math.min(this.backoff.maxMs, this.backoff.initialMs * 2 ** this.attempt);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      const channels = this.activeChannels();
      if (channels.length > 0) this.connect(channels);
      else this.connectedKey = "";
    }, delay);
  }

  private disconnect(): void {
    this.source?.close();
    this.source = null;
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.connectedKey = "";
  }

  private dispatch(eventName: string | null, raw: unknown): void {
    const event = parseStreamMessage(eventName, raw);
    if (!event) return;
    const channel = channelOf(event);
    for (const l of [...this.listeners]) if (l.channels.has(channel)) l.onEvent(event);
  }
}
