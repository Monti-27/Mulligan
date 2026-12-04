import { Inject, Injectable, Logger } from '@nestjs/common';
import { HermesClient } from '@pythnetwork/hermes-client';
import type { ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG } from '../../contracts/index.js';
import { HermesPriceUpdate, ParsedFeedUpdate, feedKey } from './hermes-messages.js';

type HermesEventSource = Awaited<ReturnType<HermesClient['getPriceUpdatesStream']>>;

/** A feed's parsed price together with the signed accumulator update that carries it. */
export interface FeedUpdate {
  parsed: ParsedFeedUpdate;
  /** Base64 accumulator updates. Shared by every feed in the same Hermes response. */
  updates: string[];
}

export interface PriceStreamHandle {
  close(): void;
  readonly closed: boolean;
}

/**
 * The only Hermes client in the backend. `accessToken` makes the client send
 * `Authorization: Bearer <PYTH_API_KEY>` on REST calls and on the SSE stream (eventsource v3 with
 * a custom fetch, so headers work in Node).
 */
@Injectable()
export class HermesService {
  private readonly logger = new Logger(HermesService.name);
  private readonly client: HermesClient;

  constructor(@Inject(APP_CONFIG) env: ServerEnv) {
    this.client = new HermesClient(env.PYTH_HERMES_URL, { accessToken: env.PYTH_API_KEY });
  }

  /** Latest update for each feed (one request, one shared accumulator update). */
  async latest(feedIds: readonly string[]): Promise<FeedUpdate[]> {
    const res = await this.client.getLatestPriceUpdates([...feedIds], {
      encoding: 'base64',
      parsed: true,
    });
    return split(HermesPriceUpdate.parse(res));
  }

  /**
   * First update of one feed whose publish_time is strictly after `afterUnixS` (Hermes answers
   * /v2/updates/price/{t} with the first update at or after t). Null when Hermes has none yet.
   */
  async firstAfter(feedId: string, afterUnixS: number): Promise<FeedUpdate | null> {
    try {
      const res = await this.client.getPriceUpdatesAtTimestamp(afterUnixS + 1, [feedId], {
        encoding: 'base64',
        parsed: true,
      });
      return pick(split(HermesPriceUpdate.parse(res)), feedId, afterUnixS);
    } catch (err) {
      this.logger.debug(`no update after ${afterUnixS} yet: ${String(err)}`);
      return null;
    }
  }

  /** Latest update of one feed, accepted only if published after `afterUnixS`. */
  async latestAfter(feedId: string, afterUnixS: number): Promise<FeedUpdate | null> {
    try {
      return pick(await this.latest([feedId]), feedId, afterUnixS);
    } catch (err) {
      this.logger.warn(`latest update failed: ${String(err)}`);
      return null;
    }
  }

  /** Opens the SSE stream. `onClose` fires once if the server or network ends it for good. */
  async stream(
    feedIds: readonly string[],
    onUpdate: (update: FeedUpdate) => void,
    onClose: (reason: string) => void,
  ): Promise<PriceStreamHandle> {
    const source: HermesEventSource = await this.client.getPriceUpdatesStream([...feedIds], {
      encoding: 'base64',
      parsed: true,
    });
    let closed = false;
    const finish = (reason: string) => {
      if (closed) return;
      closed = true;
      source.close();
      onClose(reason);
    };
    source.onmessage = (event) => {
      const message = parseMessage(String(event.data));
      if (!message) {
        this.logger.warn('dropped a malformed Hermes stream message');
        return;
      }
      for (const update of split(message)) onUpdate(update);
    };
    // eventsource retries network errors on its own; CLOSED means it gave up (e.g. 401, 5xx).
    source.onerror = (event) => {
      if (source.readyState === source.CLOSED) finish(`stream closed: ${event.message ?? 'error'}`);
    };
    return {
      close: () => finish('closed by caller'),
      get closed() {
        return closed;
      },
    };
  }
}

function parseMessage(raw: string): HermesPriceUpdate | null {
  try {
    const result = HermesPriceUpdate.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function split(update: HermesPriceUpdate): FeedUpdate[] {
  if (update.binary.encoding !== 'base64') return [];
  return (update.parsed ?? []).map((parsed) => ({ parsed, updates: update.binary.data }));
}

function pick(updates: FeedUpdate[], feedId: string, afterUnixS: number): FeedUpdate | null {
  const key = feedKey(feedId);
  const found = updates.find((u) => feedKey(u.parsed.id) === key);
  return found && found.parsed.price.publish_time > afterUnixS ? found : null;
}
