/**
 * Owner: A5. The one error type every data call rejects with, in paper and live mode.
 * `code` is the backend ApiError code (or a program error name such as `CollateralTooSmall`);
 * client-side failures use the codes below.
 */
export const CLIENT_ERROR_CODES = {
  network: "network_error",
  invalidResponse: "invalid_response",
  invalidRequest: "invalid_request",
  unauthenticated: "unauthenticated",
  noPrice: "no_price",
} as const;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** HTTP status, or 0 when the request never got a response. */
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
