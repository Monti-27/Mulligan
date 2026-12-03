import { Global, Module } from '@nestjs/common';
import { Redis } from '@upstash/redis';
import type { ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG, REDIS } from '../../contracts/index.js';

/** Provides REDIS (Upstash REST client) to every module. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [APP_CONFIG],
      useFactory: (config: ServerEnv) =>
        new Redis({
          url: config.UPSTASH_REDIS_REST_URL,
          token: config.UPSTASH_REDIS_REST_TOKEN,
        }),
    },
  ],
  exports: [REDIS],
})
export class RedisModule {}
