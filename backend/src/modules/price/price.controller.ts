import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { ApiRoutes, type CandlesResponse } from '@mulligan/schemas';
import type { z } from 'zod';
import { CandleRepo } from './candle.repo.js';
import { MINUTE_S, RESOLUTION_SECONDS, aggregate, bucketOf } from './candles.js';
import { PriceService } from './price.service.js';

const route = ApiRoutes.priceHistory;
/** Most candles one history response carries, whatever the resolution. */
export const MAX_CANDLES = 300;

/** Validation runs in the global StandardSchemaValidationPipe (A2, common/http-setup.ts). */
@Controller()
export class PriceController {
  constructor(
    private readonly prices: PriceService,
    private readonly repo: CandleRepo,
  ) {}

  /** GET /price/:symbol/history?resolution=1m|5m|15m|1h&from&to (unix seconds, inclusive). */
  @Get(route.path.slice(1))
  async history(
    @Param({ schema: route.params })
    params: z.infer<typeof route.params>,
    @Query({ schema: route.query })
    query: z.infer<typeof route.query>,
  ): Promise<CandlesResponse> {
    const { symbol } = params;
    if (!this.prices.hasSymbol(symbol)) throw new NotFoundException(`unknown market ${symbol}`);
    const bucketS = RESOLUTION_SECONDS[query.resolution];
    const to = query.to ?? Math.floor(Date.now() / 1000);
    const from = bucketOf(query.from ?? to - bucketS * (MAX_CANDLES - 1), bucketS);
    const minutes = await this.repo.minutes(symbol, from, to, MAX_CANDLES * (bucketS / MINUTE_S));
    const live = this.prices.currentCandle(symbol);
    if (live && live.time >= from && live.time <= to) {
      const last = minutes[minutes.length - 1];
      if (last && last.time === live.time) minutes[minutes.length - 1] = live;
      else if (!last || last.time < live.time) minutes.push(live);
    }
    const candles = aggregate(minutes, query.resolution).slice(-MAX_CANDLES);
    return route.response.parse({ symbol, candles });
  }
}
