import { z } from "zod";
import { FeedEvent, Pool, Position } from "./domain.js";
import { Address, MarketSymbol, PriceE8, TxSignature, UnixSeconds } from "./primitives.js";

export const PriceTick = z.object({
  symbol: MarketSymbol,
  priceE8: PriceE8,
  confE8: PriceE8,
  /** Display-only float in USD. */
  price: z.number().positive(),
  publishTime: UnixSeconds,
});
export type PriceTick = z.infer<typeof PriceTick>;

export const TxStatusEvent = z.object({
  txId: z.string().uuid(),
  /** Wallet that signed; tx events are delivered on the positions:<wallet> channel. */
  wallet: Address,
  signature: TxSignature,
  status: z.enum(["confirmed", "failed"]),
  error: z.string().optional(),
});
export type TxStatusEvent = z.infer<typeof TxStatusEvent>;

/** Every SSE message on GET /stream. `event:` line equals `type`. */
export const StreamEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("price"), data: PriceTick }),
  z.object({ type: z.literal("position"), data: Position }),
  z.object({ type: z.literal("feed"), data: FeedEvent }),
  z.object({ type: z.literal("pool"), data: Pool }),
  z.object({ type: z.literal("tx"), data: TxStatusEvent }),
]);
export type StreamEvent = z.infer<typeof StreamEvent>;
export type StreamEventType = StreamEvent["type"];

/**
 * Channel grammar for ?channels= : price:<SYMBOL>, positions:<owner>, feed, pool.
 * Routing: price -> price:<symbol>; position and tx -> positions:<owner|wallet>; feed -> feed; pool -> pool.
 */
export const StreamChannel = z.union([
  z.string().regex(/^price:[A-Z0-9]{1,8}$/),
  z.string().regex(/^positions:[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  z.literal("feed"),
  z.literal("pool"),
]);
export type StreamChannel = z.infer<typeof StreamChannel>;

export function parseChannels(raw: string): StreamChannel[] {
  return raw
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c.length > 0)
    .map((c) => StreamChannel.parse(c));
}
