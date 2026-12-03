import type { StreamEvent } from '@mulligan/schemas';

/**
 * Implemented by A3 (stream module). Provided globally under STREAM_PUBLISHER.
 * Routing: price -> price:<symbol>; position -> positions:<owner>; tx -> positions:<wallet>;
 * feed -> feed; pool -> pool.
 */
export interface StreamPublisher {
  publish(event: StreamEvent): void;
}
