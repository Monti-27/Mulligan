import { Inject, Injectable, Logger } from '@nestjs/common';
import { address } from '@solana/kit';
import { toLegacyInstruction } from '@mulligan/sdk';
import type { Market, Position, PriceTick } from '@mulligan/schemas';
import {
  CHAIN_READER,
  PRICE_FEED,
  type ChainConfig,
  type ChainReader,
  type PriceFeed,
} from '../../contracts/index.js';
import { PythPosterService } from '../../infra/pyth/pyth-poster.service.js';
import { FILL_LOCK_TTL_MS, FillLock } from '../executor/fill-lock.js';
import { WORKER_PROGRAM, type WorkerProgram } from '../executor/worker-program.js';
import { IndexerService } from '../indexer/indexer.service.js';
import { LIVE_STATUSES, liquidatableAt } from './liquidation-check.js';

/** How long one liquidation waits for a fresh Hermes update. */
const PRICE_WAIT_MS = FILL_LOCK_TTL_MS / 3;

/**
 * Checks every price tick against a cached list of live positions and sends `liquidate` with a
 * freshly posted price. Shares `lock:fill:{position}` with the executor so a fill and a
 * liquidation never race on one position.
 */
@Injectable()
export class LiquidationWatcher {
  private readonly logger = new Logger(LiquidationWatcher.name);
  private positions = new Map<string, Position>();
  private markets = new Map<string, Market>();
  private config: ChainConfig | null = null;
  private readonly inFlight = new Set<string>();

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(WORKER_PROGRAM) private readonly program: WorkerProgram,
    private readonly poster: PythPosterService,
    private readonly lock: FillLock,
    private readonly indexer: IndexerService,
  ) {}

  /** Reloads live positions, markets and config from chain. */
  async refresh(): Promise<void> {
    const [positions, markets, config] = await Promise.all([
      this.chain.listPositionsByStatus([...LIVE_STATUSES]),
      this.chain.listMarkets(),
      this.chain.getConfig(),
    ]);
    this.positions = new Map(positions.map((p) => [p.address, p]));
    this.markets = new Map(markets.map((m) => [m.symbol, m]));
    this.config = config;
  }

  onTick(tick: PriceTick): void {
    const market = this.markets.get(tick.symbol);
    const config = this.config;
    if (!market || !config) return;
    const mark = BigInt(tick.priceE8);
    for (const position of this.positions.values()) {
      if (position.symbol !== tick.symbol || this.inFlight.has(position.address)) continue;
      if (liquidatableAt(position, market, config.closeFeeBps, mark)) void this.liquidate(position.address);
    }
  }

  private async liquidate(positionAddress: string): Promise<void> {
    this.inFlight.add(positionAddress);
    const token = await this.lock.acquire(positionAddress).catch(() => null);
    let done = false;
    try {
      if (token) done = await this.tryLiquidate(positionAddress);
    } catch (err) {
      this.logger.warn(`liquidate ${positionAddress} failed: ${String(err)}`);
    } finally {
      if (token && !done) await this.lock.release(positionAddress, token).catch(() => undefined);
      this.inFlight.delete(positionAddress);
    }
  }

  private async tryLiquidate(positionAddress: string): Promise<boolean> {
    const [position, config] = await Promise.all([this.chain.getPosition(positionAddress), this.chain.getConfig()]);
    const market = position ? this.markets.get(position.symbol) : undefined;
    if (!position || !market || position.openedAt === null) {
      this.positions.delete(positionAddress);
      return false;
    }
    // liquidate needs publish_time >= opened_at and an age within max_price_age_s.
    const nowS = Math.floor(Date.now() / 1000);
    const floor = Math.max(position.openedAt - 1, nowS - config.maxPriceAgeS);
    const update = await this.prices.fetchUpdateAfter(position.symbol, floor, PRICE_WAIT_MS);
    if (!update || !liquidatableAt(position, market, config.closeFeeBps, update.priceE8)) return false;
    const signatures = await this.poster.postAndConsume(update.updates, market.feedId, async (priceUpdate) =>
      toLegacyInstruction(
        await this.program.liquidate({
          position: address(position.address),
          owner: address(position.owner),
          market: address(market.address),
          usdcMint: address(config.usdcMint),
          priceUpdate: address(priceUpdate),
        }),
      ),
    );
    const signature = signatures[signatures.length - 1] ?? null;
    this.logger.log(`liquidated ${positionAddress} at ${update.priceE8} (${signature})`);
    this.positions.delete(positionAddress);
    await this.indexer.refreshPosition(positionAddress, { signature });
    await this.indexer.refreshPool();
    return true;
  }
}
