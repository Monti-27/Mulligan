import { Module } from '@nestjs/common';
import { PythModule } from '../../infra/pyth/pyth.module.js';
import { ExecutorModule } from '../executor/executor.module.js';
import { IndexerModule } from '../indexer/indexer.module.js';
import { ExecutorTxService } from './executor-tx.service.js';
import { KeeperService } from './keeper.service.js';
import { LiquidationWatcher } from './liquidation.watcher.js';
import { SigmaJob } from './sigma.job.js';
import { SweepJob } from './sweep.job.js';

/** Owner: A3. set_sigma, liquidations on every tick, close_settled sweeps. */
/** SchedulerRegistry comes from ScheduleModule.forRoot() (global), imported once in ExecutorModule. */
@Module({
  imports: [PythModule, ExecutorModule, IndexerModule],
  providers: [KeeperService, SigmaJob, SweepJob, LiquidationWatcher, ExecutorTxService],
})
export class KeeperModule {}
