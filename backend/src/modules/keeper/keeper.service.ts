import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { Subscription } from 'rxjs';
import type { ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG, PRICE_FEED, type PriceFeed } from '../../contracts/index.js';
import { LiquidationWatcher } from './liquidation.watcher.js';
import { SigmaJob } from './sigma.job.js';
import { SweepJob } from './sweep.job.js';

/** Engineering plan: the liquidation watcher's cached live-position list is refreshed every 10 s. */
export const LIVE_POSITIONS_REFRESH_MS = 10_000;

/** Registers the keeper intervals (from env) and feeds price ticks to the liquidation watcher. */
@Injectable()
export class KeeperService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(KeeperService.name);
  private readonly running = new Set<string>();
  private readonly names: string[] = [];
  private ticks: Subscription | null = null;

  constructor(
    private readonly scheduler: SchedulerRegistry,
    private readonly sigma: SigmaJob,
    private readonly sweep: SweepJob,
    private readonly watcher: LiquidationWatcher,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
  ) {}

  onApplicationBootstrap(): void {
    this.every('keeper-sigma', this.env.KEEPER_SIGMA_MS, () => this.sigma.run());
    this.every('keeper-sweep', this.env.KEEPER_SWEEP_MS, () => this.sweep.run());
    this.every('keeper-live-positions', LIVE_POSITIONS_REFRESH_MS, () => this.watcher.refresh());
    void this.guarded('keeper-live-positions', () => this.watcher.refresh());
    this.ticks = this.prices.ticks$.subscribe((tick) => this.watcher.onTick(tick));
  }

  onModuleDestroy(): void {
    this.ticks?.unsubscribe();
    for (const name of this.names) {
      if (this.scheduler.doesExist('interval', name)) this.scheduler.deleteInterval(name);
    }
  }

  private every(name: string, ms: number, job: () => Promise<void>): void {
    this.scheduler.addInterval(name, setInterval(() => void this.guarded(name, job), ms));
    this.names.push(name);
  }

  /** One run per job at a time; a slow run skips the next ticks instead of piling up. */
  private async guarded(name: string, job: () => Promise<void>): Promise<void> {
    if (this.running.has(name)) return;
    this.running.add(name);
    try {
      await job();
    } catch (err) {
      this.logger.warn(`${name} failed: ${String(err)}`);
    } finally {
      this.running.delete(name);
    }
  }
}
