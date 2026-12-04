import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PythModule } from '../../infra/pyth/pyth.module.js';
import { IndexerModule } from '../indexer/indexer.module.js';
import { ExecutorService } from './executor.service.js';
import { FillLock } from './fill-lock.js';
import { FillService } from './fill.service.js';
import { CodamaWorkerProgram } from './worker-program.codama.js';
import { WORKER_PROGRAM } from './worker-program.js';

/** Owner: A3. Fills request_open / request_close / request_mulligan with the first Pyth price after them. */
@Module({
  // ScheduleModule.forRoot() is global; this is its only import (the keeper relies on it).
  imports: [ScheduleModule.forRoot(), PythModule, IndexerModule],
  providers: [ExecutorService, FillService, FillLock, { provide: WORKER_PROGRAM, useClass: CodamaWorkerProgram }],
  exports: [FillLock, WORKER_PROGRAM],
})
export class ExecutorModule {}
