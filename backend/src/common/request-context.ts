import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Express request with the fields this app attaches. */
export type AppRequest = Request & { requestId?: string; userId?: string };

const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;
const logger = new Logger('HTTP');

/**
 * Gives every request an id (the caller's `x-request-id` when it is safe, otherwise a UUID),
 * echoes it in the response and logs one line per request with it.
 */
export function requestContextMiddleware(
  req: AppRequest,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId =
    incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const user = req.userId ? ` user=${req.userId}` : '';
    logger.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms rid=${requestId}${user}`,
    );
  });
  next();
}
