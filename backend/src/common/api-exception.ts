import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiError } from '@mulligan/schemas';

/** An error that renders as `ApiError { code, message, details? }` with the given HTTP status. */
export class ApiException extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: HttpStatus,
    readonly details?: unknown,
  ) {
    super(message, status);
  }

  toBody(): ApiError {
    return this.details === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, details: this.details };
  }
}

export const badRequest = (code: string, message: string, details?: unknown) =>
  new ApiException(code, message, HttpStatus.BAD_REQUEST, details);
export const notFound = (code: string, message: string) =>
  new ApiException(code, message, HttpStatus.NOT_FOUND);
export const conflict = (code: string, message: string, details?: unknown) =>
  new ApiException(code, message, HttpStatus.CONFLICT, details);
export const forbidden = (code: string, message: string) =>
  new ApiException(code, message, HttpStatus.FORBIDDEN);
export const unavailable = (code: string, message: string) =>
  new ApiException(code, message, HttpStatus.SERVICE_UNAVAILABLE);
