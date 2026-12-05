import { Injectable, type MessageEvent } from '@nestjs/common';
import { Subject, defer, filter, finalize, interval, map, merge, type Observable } from 'rxjs';
import type { StreamChannel, StreamEvent } from '@mulligan/schemas';
import type { StreamPublisher } from '../../contracts/index.js';
import { channelFor } from './routing.js';

/** SPEC section 4: a heartbeat comment every 15 s keeps proxies from closing idle streams. */
export const HEARTBEAT_MS = 15_000;

/** One in-process subject; a single backend replica runs, so no pub/sub is needed. */
@Injectable()
export class StreamService implements StreamPublisher {
  private readonly events = new Subject<StreamEvent>();
  private open = 0;

  publish(event: StreamEvent): void {
    this.events.next(event);
  }

  /**
   * Events for the requested channels as SSE messages, plus the heartbeat. Nest unsubscribes
   * when the client disconnects, which tears down both inner subscriptions.
   */
  subscribe(channels: readonly StreamChannel[], heartbeatMs = HEARTBEAT_MS): Observable<MessageEvent> {
    const wanted = new Set<string>(channels);
    return defer(() => {
      this.open += 1;
      const events$ = this.events.pipe(
        filter((event) => wanted.has(channelFor(event))),
        map((event): MessageEvent => ({ type: event.type, data: event })),
      );
      const heartbeat$ = interval(heartbeatMs).pipe(map((): MessageEvent => ({ comment: 'heartbeat' })));
      return merge(events$, heartbeat$).pipe(
        finalize(() => {
          this.open -= 1;
        }),
      );
    });
  }

  /** Currently connected SSE clients. */
  get connections(): number {
    return this.open;
  }
}
