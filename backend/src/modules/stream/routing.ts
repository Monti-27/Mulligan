import type { StreamChannel, StreamEvent } from '@mulligan/schemas';

/**
 * SPEC section 4 routing: price -> price:<symbol>; position -> positions:<owner>;
 * tx -> positions:<wallet>; feed -> feed; pool -> pool.
 */
export function channelFor(event: StreamEvent): StreamChannel {
  switch (event.type) {
    case 'price':
      return `price:${event.data.symbol}`;
    case 'position':
      return `positions:${event.data.owner}`;
    case 'tx':
      return `positions:${event.data.wallet}`;
    case 'feed':
      return 'feed';
    case 'pool':
      return 'pool';
  }
}
