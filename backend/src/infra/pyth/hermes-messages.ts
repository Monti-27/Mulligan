import { z } from 'zod';

/**
 * Hermes v2 price update payload (REST and SSE share it). The client validates REST responses
 * itself; SSE messages arrive as raw strings, so they are parsed here.
 */
const RpcPrice = z.object({
  price: z.string().regex(/^-?\d+$/),
  conf: z.string().regex(/^\d+$/),
  expo: z.number().int(),
  publish_time: z.number().int().nonnegative(),
});

export const ParsedFeedUpdate = z.object({
  id: z.string().regex(/^(0x)?[0-9a-fA-F]{64}$/),
  price: RpcPrice,
});
export type ParsedFeedUpdate = z.infer<typeof ParsedFeedUpdate>;

export const HermesPriceUpdate = z.object({
  binary: z.object({ encoding: z.enum(['hex', 'base64']), data: z.array(z.string()) }),
  parsed: z.array(ParsedFeedUpdate).nullish(),
});
export type HermesPriceUpdate = z.infer<typeof HermesPriceUpdate>;

/** Feed ids are compared as lowercase hex without the 0x prefix. */
export function feedKey(feedId: string): string {
  return feedId.toLowerCase().replace(/^0x/, '');
}
