import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ServerEnv } from '@mulligan/schemas';
import { AppModule } from './app.module.js';
import { configureHttpApp } from './common/http-setup.js';
import { InvalidEnvError } from './config/load-config.js';
import { APP_CONFIG } from './contracts/index.js';

async function bootstrap(): Promise<void> {
  // abortOnError: false lets an invalid env reach the readable handler below.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
  });
  // Helius batches can exceed Express's 100 kb default.
  app.useBodyParser('json', { limit: '2mb' });
  const config = app.get<ServerEnv>(APP_CONFIG);
  configureHttpApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  new Logger('Bootstrap').log(
    `Mulligan API listening on :${config.PORT} (${config.SOLANA_CLUSTER})`,
  );
}

try {
  await bootstrap();
} catch (error) {
  if (error instanceof InvalidEnvError) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exit(1);
}
