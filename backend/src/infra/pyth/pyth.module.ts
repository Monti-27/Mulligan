import { Module } from '@nestjs/common';
import { HermesService } from './hermes.service.js';
import { PythPosterService } from './pyth-poster.service.js';

/** Owner: A3. Hermes transport and the on-chain price poster, shared by price, executor, keeper. */
@Module({
  providers: [HermesService, PythPosterService],
  exports: [HermesService, PythPosterService],
})
export class PythModule {}
