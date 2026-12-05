import { Inject, Injectable, Logger } from '@nestjs/common';
import { address } from '@solana/kit';
import type { Position, PositionStatus, ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG, CHAIN_READER, type ChainReader } from '../../contracts/index.js';
import { WORKER_PROGRAM, type WorkerProgram } from '../executor/worker-program.js';
import { IndexerService } from '../indexer/indexer.service.js';
import { ExecutorTxService } from './executor-tx.service.js';

/** Statuses close_settled accepts (Position::is_settled). */
export const SETTLED_STATUSES = [
  'closed',
  'mulliganed',
  'liquidated',
  'rejected',
  'cancelled',
] as const satisfies PositionStatus[];

/**
 * Runs close_settled on finished positions (rent back to config.rent_payer). A position is swept
 * only once it has been final for a full sweep interval, so clients see its last state on chain,
 * and the indexer stores that state first. The keeper never cancels: cancel_request needs the owner.
 */
@Injectable()
export class SweepJob {
  private readonly logger = new Logger(SweepJob.name);

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(WORKER_PROGRAM) private readonly program: WorkerProgram,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
    private readonly indexer: IndexerService,
    private readonly tx: ExecutorTxService,
  ) {}

  async run(): Promise<void> {
    const [settled, config] = await Promise.all([
      this.chain.listPositionsByStatus([...SETTLED_STATUSES]),
      this.chain.getConfig(),
    ]);
    const nowS = Math.floor(Date.now() / 1000);
    for (const position of settled.filter((p) => isSweepable(p, nowS, this.env.KEEPER_SWEEP_MS))) {
      try {
        await this.indexer.refreshPosition(position.address);
        const ix = await this.program.closeSettled({
          position: address(position.address),
          rentPayer: address(config.rentPayer),
        });
        await this.tx.send([ix]);
      } catch (err) {
        this.logger.warn(`close_settled ${position.address} failed: ${String(err)}`);
      }
    }
  }
}

/** Final for at least one sweep interval (rejected and cancelled requests may carry no closedAt). */
export function isSweepable(position: Position, nowS: number, sweepMs: number): boolean {
  const finalAt = position.closedAt ?? position.requestedAt;
  return finalAt === null || nowS - finalAt >= sweepMs / 1000;
}
