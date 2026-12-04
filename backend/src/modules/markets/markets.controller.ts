import { Controller, Get, Inject, Param } from '@nestjs/common';
import {
  ApiRoutes,
  MarketResponse,
  MarketsResponse,
  PublicConfig,
  SymbolParams,
} from '@mulligan/schemas';
import { z } from 'zod';
import { notFound } from '../../common/api-exception.js';
import { CHAIN_READER, type ChainReader } from '../../contracts/index.js';

@Controller()
export class MarketsController {
  constructor(@Inject(CHAIN_READER) private readonly chain: ChainReader) {}

  @Get(ApiRoutes.markets.path)
  async list(): Promise<MarketsResponse> {
    const [config, markets] = await Promise.all([
      this.chain.getConfig(),
      this.chain.listMarkets(),
    ]);
    return MarketsResponse.parse({
      config: PublicConfig.parse(config),
      markets,
    });
  }

  @Get(ApiRoutes.market.path)
  async one(
    @Param({ schema: SymbolParams }) params: z.infer<typeof SymbolParams>,
  ) {
    const market = await this.chain.getMarket(params.symbol);
    if (!market)
      throw notFound('market_not_found', `No market ${params.symbol}`);
    return MarketResponse.parse(market);
  }
}
