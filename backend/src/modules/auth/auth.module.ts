import { Global, Module } from '@nestjs/common';
import type { ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG } from '../../contracts/index.js';
import {
  ACCESS_TOKEN_VERIFIER,
  createPrivyVerifier,
} from './access-token-verifier.js';
import { PrivyAuthGuard } from './privy-auth.guard.js';
import { RateLimitGuard, RateLimitService } from './rate-limit.js';

/** Privy bearer auth and per-user rate limits, available to every controller module. */
@Global()
@Module({
  providers: [
    {
      provide: ACCESS_TOKEN_VERIFIER,
      inject: [APP_CONFIG],
      useFactory: (config: ServerEnv) => createPrivyVerifier(config),
    },
    PrivyAuthGuard,
    RateLimitService,
    RateLimitGuard,
  ],
  exports: [
    ACCESS_TOKEN_VERIFIER,
    PrivyAuthGuard,
    RateLimitService,
    RateLimitGuard,
  ],
})
export class AuthModule {}
