import { Global, Module } from '@nestjs/common';
import { PRICE_FEED } from '../../contracts/index.js';
import { PythModule } from '../../infra/pyth/pyth.module.js';
import { CandleRepo } from './candle.repo.js';
import { PriceController } from './price.controller.js';
import { PriceService } from './price.service.js';

/** Owner: A3. Global: provides PRICE_FEED to A2 (quotes, mark prices) and A3 (executor, keeper). */
@Global()
@Module({
  imports: [PythModule],
  controllers: [PriceController],
  providers: [PriceService, CandleRepo, { provide: PRICE_FEED, useExisting: PriceService }],
  exports: [PRICE_FEED, PriceService],
})
export class PriceModule {}
