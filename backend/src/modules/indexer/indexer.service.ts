import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Position, ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  CHAIN_READER,
  STREAM_PUBLISHER,
  type ChainReader,
  type StreamPublisher,
} from '../../contracts/index.js';
import { programTouches, type HeliusWebhookPayload } from '../../infra/helius/helius-payload.js';
import { MINUTE_S, bucketOf } from '../price/candles.js';
import { deriveFeedEvents } from './feed-derivation.js';
import { PositionRepo } from './position.repo.js';

export interface RefreshContext {
  signature?: string | null;
  slot?: number | null;
}

export interface IngestResult {
  transactions: number;
  positions: number;
}

/**
 * Re-reads touched accounts from chain (never trusts webhook contents), upserts the read model,
 * derives feed events from status transitions and publishes position, feed and pool events.
 * Exported for the executor and keeper, which refresh positions right after their own fills.
 */
@Injectable()
export class IndexerService {
  private readonly logger = new Logger(IndexerService.name);
  /** Per-position chains so a webhook and an executor refresh never race on the stored status. */
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly repo: PositionRepo,
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(STREAM_PUBLISHER) private readonly publisher: StreamPublisher,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
  ) {}

  async ingest(payload: HeliusWebhookPayload): Promise<IngestResult> {
    const touches = programTouches(payload, this.env.PROGRAM_ID);
    let found = 0;
    for (const touch of touches) {
      for (const account of touch.accounts) {
        const position = await this.refreshSafely(account, { signature: touch.signature, slot: touch.slot });
        if (position) found += 1;
      }
    }
    if (touches.length > 0) await this.refreshPool();
    return { transactions: touches.length, positions: found };
  }

  /** Reads the account; null when it is not a Position (or no longer exists). */
  refreshPosition(address: string, ctx: RefreshContext = {}): Promise<Position | null> {
    const previous = this.queues.get(address) ?? Promise.resolve();
    const run = previous.then(
      () => this.refreshNow(address, ctx),
      () => this.refreshNow(address, ctx),
    );
    this.queues.set(address, run);
    void run.finally(() => {
      if (this.queues.get(address) === run) this.queues.delete(address);
    });
    return run;
  }

  async refreshPool(): Promise<void> {
    try {
      const pool = await this.chain.getPool();
      this.publisher.publish({ type: 'pool', data: pool });
      await this.repo.snapshotPool(pool, bucketOf(Math.floor(Date.now() / 1000), MINUTE_S));
    } catch (err) {
      this.logger.warn(`pool refresh failed: ${String(err)}`);
    }
  }

  private async refreshSafely(address: string, ctx: RefreshContext): Promise<Position | null> {
    try {
      return await this.refreshPosition(address, ctx);
    } catch (err) {
      this.logger.warn(`refresh of ${address} failed: ${String(err)}`);
      return null;
    }
  }

  private async refreshNow(address: string, ctx: RefreshContext): Promise<Position | null> {
    const next = await this.chain.getPosition(address);
    if (!next) return null;
    const prev = await this.repo.statusOf(address);
    const slot = ctx.slot ?? null;
    await this.repo.upsert(next, slot);
    const derived = deriveFeedEvents(prev, next, {
      signature: ctx.signature ?? null,
      nowS: Math.floor(Date.now() / 1000),
    });
    const fresh = await this.repo.insertEvents(derived, slot);
    this.publisher.publish({ type: 'position', data: next });
    for (const event of fresh) this.publisher.publish({ type: 'feed', data: event });
    return next;
  }
}
