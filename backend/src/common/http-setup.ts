import type { INestApplication } from '@nestjs/common';
import type { ServerEnv } from '@mulligan/schemas';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import {
  REQUEST_ID_HEADER,
  requestContextMiddleware,
} from './request-context.js';
import { createValidationPipe } from './validation.js';

/** Shared HTTP wiring for main.ts and tests: request ids, validation, error shape, CORS. */
export function configureHttpApp(
  app: INestApplication,
  config: Pick<ServerEnv, 'CORS_ORIGINS'>,
): void {
  app.use(requestContextMiddleware);
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableCors({
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', REQUEST_ID_HEADER],
    exposedHeaders: [REQUEST_ID_HEADER],
    credentials: false,
  });
}
