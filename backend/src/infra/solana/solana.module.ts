import { Global, Module } from '@nestjs/common';
import type { ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  SOLANA_CLIENT,
  type SolanaClient,
} from '../../contracts/index.js';
import { createMulliganProgram } from './program.js';
import { MULLIGAN_PROGRAM } from './program-types.js';
import { createSolanaClient } from './solana-client.js';

/** Provides SOLANA_CLIENT (contract) and MULLIGAN_PROGRAM (generated-client adapter) to every module. */
@Global()
@Module({
  providers: [
    {
      provide: SOLANA_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: ServerEnv) => createSolanaClient(config),
    },
    {
      provide: MULLIGAN_PROGRAM,
      inject: [SOLANA_CLIENT],
      useFactory: (solana: SolanaClient) => createMulliganProgram(solana),
    },
  ],
  exports: [SOLANA_CLIENT, MULLIGAN_PROGRAM],
})
export class SolanaModule {}
