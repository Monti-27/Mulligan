import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { filter, type Subscription } from 'rxjs';
import type { ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  CHAIN_READER,
  TxEventBus,
  type ChainReader,
  type TxKind,
  type TxSettledEvent,
} from '../../contracts/index.js';
import { IndexerService } from '../indexer/indexer.service.js';
import { PENDING_STATUSES } from './fill-rules.js';
import { FillService } from './fill.service.js';

const FILL_TRIGGERS: ReadonlySet<TxKind> = new Set(['request_open', 'request_close', 'request_mulligan']);
/** Position-changing user transactions; their confirmation is pushed to the UI right away. */
const POSITION_TXS: ReadonlySet<TxKind> = new Set([...FILL_TRIGGERS, 'cancel_request']);
export const EXECUTOR_SCAN = 'executor-scan';

/** Fills on Tx confirmations, plus a safety scan of every pending position each EXECUTOR_SCAN_MS. */
@Injectable()
export class ExecutorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ExecutorService.name);
  private subscription: Subscription | null = null;
  private scanning = false;

  constructor(
    private readonly bus: TxEventBus,
    private readonly fills: FillService,
    private readonly indexer: IndexerService,
    private readonly scheduler: SchedulerRegistry,
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
  ) {}

  onApplicationBootstrap(): void {
    this.subscription = this.bus.events$
      .pipe(filter((e) => e.status === 'confirmed' && e.position !== null && POSITION_TXS.has(e.kind)))
      .subscribe((e) => void this.onConfirmed(e));
    this.scheduler.addInterval(EXECUTOR_SCAN, setInterval(() => void this.scan(), this.env.EXECUTOR_SCAN_MS));
  }

  onModuleDestroy(): void {
    this.subscription?.unsubscribe();
    if (this.scheduler.doesExist('interval', EXECUTOR_SCAN)) this.scheduler.deleteInterval(EXECUTOR_SCAN);
  }

  async scan(): Promise<void> {
    if (this.scanning) return;
    this.scanning = true;
    try {
      const pending = await this.chain.listPositionsByStatus([...PENDING_STATUSES]);
      this.fills.prune(pending.map((p) => p.address));
      await Promise.all(pending.map((p) => this.fills.fill(p.address)));
    } catch (err) {
      this.logger.warn(`pending scan failed: ${String(err)}`);
    } finally {
      this.scanning = false;
    }
  }

  private async onConfirmed(event: TxSettledEvent): Promise<void> {
    const position = event.position;
    if (!position) return;
    try {
      // The fill does not wait on the refresh; the indexer orders refreshes per position.
      const fill = FILL_TRIGGERS.has(event.kind) ? this.fills.fill(position) : Promise.resolve();
      await Promise.all([this.indexer.refreshPosition(position, { signature: event.signature }), fill]);
    } catch (err) {
      this.logger.warn(`handling ${event.kind} ${event.position} failed: ${String(err)}`);
    }
  }
}
