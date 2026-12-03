import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from '../contracts/index.js';
import { loadDotEnv, parseServerEnv } from './load-config.js';

/** Provides APP_CONFIG (validated ServerEnv) to every module. Boot fails on a bad env. */
@Global()
@Module({
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => {
        loadDotEnv();
        return parseServerEnv(process.env);
      },
    },
  ],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
