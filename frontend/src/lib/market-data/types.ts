/** A public reference price feed: real candles and real-time ticks for one product. */

export interface FeedCandle {
  /** Bucket start, unix seconds. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Base-asset volume. */
  volume: number;
}

export interface FeedTick {
  price: number;
  bid: number | null;
  ask: number | null;
  /** Trade time, unix seconds. */
  time: number;
}

export interface ReferenceFeed {
  /** Human label for the source, shown next to prices ("Coinbase SOL-USD"). */
  readonly label: string;
  /** Candle sizes this venue serves, in seconds. */
  readonly granularities: readonly number[];
  /** Up to `limit` most recent candles, oldest first. */
  candles(granularityS: number, limit?: number): Promise<FeedCandle[]>;
  /** Real-time ticks. Returns an unsubscribe function. */
  subscribe(onTick: (tick: FeedTick) => void): () => void;
}
