import { Global, Module } from '@nestjs/common';
import { CHAIN_READER } from '../../contracts/index.js';
import { ChainReaderService } from './chain-reader.service.js';
import { MarketsController } from './markets.controller.js';

/** Serves /markets and provides CHAIN_READER globally (A3 executor, keeper, indexer use it). */
@Global()
@Module({
  controllers: [MarketsController],
  providers: [{ provide: CHAIN_READER, useClass: ChainReaderService }],
  exports: [CHAIN_READER],
})
export class MarketsModule {}
