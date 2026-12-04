import { Inject, Injectable, Logger } from '@nestjs/common';
import { address } from '@solana/kit';
import { toLegacyInstruction } from '@mulligan/sdk';
import type { Market, Position, ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  CHAIN_READER,
  PRICE_FEED,
  type ChainConfig,
  type ChainReader,
  type PriceFeed,
} from '../../contracts/index.js';
import { PythPosterService } from '../../infra/pyth/pyth-poster.service.js';
import { IndexerService } from '../indexer/indexer.service.js';
import { FILL_LOCK_TTL_MS, FillLock } from './fill-lock.js';
import {
  FILL_KIND,
  backoffMs,
  fillExpired,
  isFillablePublishTime,
  updateFloor,
  type FillTiming,
} from './fill-rules.js';
import { WORKER_PROGRAM, type FillKind, type WorkerProgram } from './worker-program.js';

export type FillOutcome =
  | 'filled'
  | 'busy'
  | 'backoff'
  | 'locked'
  | 'not_pending'
  | 'expired'
  | 'no_price'
  | 'failed';

interface RetryState {
  attempts: number;
  nextAt: number;
  lastPublishTime: number | null;
  expired: boolean;
}

/** Longest wait for a Hermes update inside one locked attempt, leaving time to post and send. */
const PRICE_WAIT_MS = FILL_LOCK_TTL_MS / 3;

/**
 * Fills one pending request: Redis lock, first Hermes update published after `requested_at`,
 * PythSolanaReceiver post + execute_* in the same flow, then an indexer refresh.
 */
@Injectable()
export class FillService {
  private readonly logger = new Logger(FillService.name);
  private readonly inFlight = new Set<string>();
  private readonly retries = new Map<string, RetryState>();

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(WORKER_PROGRAM) private readonly program: WorkerProgram,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
    private readonly poster: PythPosterService,
    private readonly lock: FillLock,
    private readonly indexer: IndexerService,
  ) {}

  async fill(positionAddress: string): Promise<FillOutcome> {
    if (this.inFlight.has(positionAddress)) return 'busy';
    const retry = this.retries.get(positionAddress);
    if (retry && (retry.expired || Date.now() < retry.nextAt)) return retry.expired ? 'expired' : 'backoff';
    this.inFlight.add(positionAddress);
    try {
      const token = await this.lock.acquire(positionAddress);
      if (!token) return 'locked';
      const outcome = await this.attempt(positionAddress).catch((err: unknown) => {
        this.logger.warn(`fill ${positionAddress} failed: ${String(err)}`);
        this.recordFailure(positionAddress, null);
        return 'failed' as const;
      });
      // A filled position keeps the lock until it expires: a lagging RPC read must not refill it.
      if (outcome !== 'filled') await this.lock.release(positionAddress, token);
      return outcome;
    } finally {
      this.inFlight.delete(positionAddress);
    }
  }

  /** Drops retry state for positions that are no longer pending. */
  prune(pendingAddresses: Iterable<string>): void {
    const keep = new Set(pendingAddresses);
    for (const key of this.retries.keys()) if (!keep.has(key)) this.retries.delete(key);
  }

  private async attempt(positionAddress: string): Promise<FillOutcome> {
    const position = await this.chain.getPosition(positionAddress);
    const kind = position ? FILL_KIND[position.status] : undefined;
    if (!position || !kind || position.requestedAt === null) {
      this.retries.delete(positionAddress);
      return 'not_pending';
    }
    const [config, market] = await Promise.all([this.chain.getConfig(), this.chain.getMarket(position.symbol)]);
    if (!market) throw new Error(`market ${position.symbol} not found`);
    const timing: FillTiming = {
      requestedAt: position.requestedAt,
      maxFillDelayS: config.maxFillDelayS,
      maxPriceAgeS: config.maxPriceAgeS,
      cancelAfterS: config.cancelAfterS,
    };
    const nowS = Math.floor(Date.now() / 1000);
    if (fillExpired(timing, nowS)) {
      this.markExpired(positionAddress);
      this.logger.warn(`${kind} request ${positionAddress} expired unfilled; the owner can cancel it`);
      return 'expired';
    }
    const retry = this.retries.get(positionAddress);
    const floor = updateFloor(timing, nowS, retry?.lastPublishTime ?? null);
    const waitMs = Math.min(PRICE_WAIT_MS, (timing.requestedAt + timing.maxFillDelayS - nowS + 1) * 1000);
    const update = await this.prices.fetchUpdateAfter(position.symbol, floor, Math.max(0, waitMs));
    // Never fill at a price published at or before the request (or after the fill window).
    if (!update || !isFillablePublishTime(update.publishTime, timing)) {
      this.recordFailure(positionAddress, null);
      return 'no_price';
    }
    try {
      const signature = await this.send(kind, position, market, config, update.updates);
      this.retries.delete(positionAddress);
      this.logger.log(`execute_${kind} ${positionAddress} at ${update.priceE8} (${signature})`);
      await this.indexer.refreshPosition(positionAddress, { signature });
      await this.indexer.refreshPool();
      return 'filled';
    } catch (err) {
      this.logger.warn(`execute_${kind} ${positionAddress} failed: ${String(err)}`);
      this.recordFailure(positionAddress, update.publishTime);
      return 'failed';
    }
  }

  private async send(
    kind: FillKind,
    position: Position,
    market: Market,
    config: ChainConfig,
    updates: string[],
  ): Promise<string> {
    const signatures = await this.poster.postAndConsume(updates, market.feedId, async (priceUpdate) =>
      toLegacyInstruction(
        await this.program.execute(kind, {
          position: address(position.address),
          owner: address(position.owner),
          market: address(market.address),
          usdcMint: address(config.usdcMint),
          priceUpdate: address(priceUpdate),
        }),
      ),
    );
    const last = signatures[signatures.length - 1];
    if (!last) throw new Error('no transaction was sent');
    return last;
  }

  private recordFailure(positionAddress: string, publishTime: number | null): void {
    const prev = this.retries.get(positionAddress);
    const attempts = (prev?.attempts ?? 0) + 1;
    this.retries.set(positionAddress, {
      attempts,
      nextAt: Date.now() + backoffMs(attempts, this.env.EXECUTOR_SCAN_MS, FILL_LOCK_TTL_MS),
      lastPublishTime: publishTime ?? prev?.lastPublishTime ?? null,
      expired: false,
    });
  }

  private markExpired(positionAddress: string): void {
    const prev = this.retries.get(positionAddress);
    this.retries.set(positionAddress, {
      attempts: prev?.attempts ?? 0,
      nextAt: Number.POSITIVE_INFINITY,
      lastPublishTime: prev?.lastPublishTime ?? null,
      expired: true,
    });
  }
}
