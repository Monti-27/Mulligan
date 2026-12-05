import { Inject, Injectable, Logger } from '@nestjs/common';
import { address } from '@solana/kit';
import { CHAIN_READER, PRICE_FEED, type ChainReader, type PriceFeed } from '../../contracts/index.js';
import { WORKER_PROGRAM, type WorkerProgram } from '../executor/worker-program.js';
import { ExecutorTxService } from './executor-tx.service.js';
import { nextSigma } from './sigma-step.js';

/** set_sigma from realized candle volatility, clamped to the market floor and max step. */
@Injectable()
export class SigmaJob {
  private readonly logger = new Logger(SigmaJob.name);

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(WORKER_PROGRAM) private readonly program: WorkerProgram,
    private readonly tx: ExecutorTxService,
  ) {}

  async run(): Promise<void> {
    for (const market of await this.chain.listMarkets()) {
      try {
        await this.updateMarket(market.address, market.symbol);
      } catch (err) {
        this.logger.warn(`set_sigma ${market.symbol} failed: ${String(err)}`);
      }
    }
  }

  private async updateMarket(marketAddress: string, symbol: string): Promise<void> {
    const realized = await this.prices.realizedSigmaDailyBps(symbol);
    if (realized === null) return;
    const state = await this.program.fetchMarketSigma(address(marketAddress));
    if (!state) return;
    const next = nextSigma({
      current: state.sigmaDailyBps,
      realized,
      floor: state.sigmaFloorBps,
      maxStepBps: state.sigmaMaxStepBps,
    });
    if (next === null) return;
    const ix = await this.program.setSigma({ market: address(marketAddress), sigmaDailyBps: next });
    const signature = await this.tx.send([ix]);
    this.logger.log(`set_sigma ${symbol} ${state.sigmaDailyBps} -> ${next} (realized ${realized}) ${signature}`);
  }
}
