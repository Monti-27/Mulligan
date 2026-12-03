import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { ApiError } from '@mulligan/schemas';
import { ApiException } from './api-exception.js';
import { toApiExceptionFromSolana } from './program-errors.js';
import type { AppRequest } from './request-context.js';

const GENERIC_CODES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'bad_request',
  [HttpStatus.UNAUTHORIZED]: 'unauthorized',
  [HttpStatus.FORBIDDEN]: 'forbidden',
  [HttpStatus.NOT_FOUND]: 'not_found',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'method_not_allowed',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'payload_too_large',
  [HttpStatus.TOO_MANY_REQUESTS]: 'rate_limited',
};

/** Renders every error as `ApiError` with a matching HTTP status. Unknown errors become 500. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<AppRequest>();
    const { status, body } = this.toApiError(exception);
    const rid = req.requestId ?? '-';
    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.originalUrl} -> ${status} ${body.code} rid=${rid}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `${req.method} ${req.originalUrl} -> ${status} ${body.code} rid=${rid}`,
      );
    }
    if (res.headersSent) return;
    res.status(status).json(body);
  }

  toApiError(exception: unknown): { status: number; body: ApiError } {
    if (exception instanceof ApiException) {
      return { status: exception.getStatus(), body: exception.toBody() };
    }
    const fromChain = toApiExceptionFromSolana(exception);
    if (fromChain)
      return { status: fromChain.getStatus(), body: fromChain.toBody() };
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return {
        status,
        body: {
          code:
            GENERIC_CODES[status] ??
            (status >= 500 ? 'internal_error' : 'http_error'),
          message: messageOf(exception),
        },
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { code: 'internal_error', message: 'Something went wrong' },
    };
  }
}

function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') return response;
  if (
    typeof response === 'object' &&
    response !== null &&
    'message' in response
  ) {
    const message: unknown = response.message;
    if (Array.isArray(message)) return message.map(String).join('; ');
    if (typeof message === 'string' && message.length > 0) return message;
  }
  return exception.message || 'Request failed';
}
