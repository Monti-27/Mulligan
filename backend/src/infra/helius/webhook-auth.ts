import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Helius sends the configured auth header value verbatim in `Authorization`. Both sides are
 * hashed first so the comparison is constant-time and leaks nothing about the secret's length.
 */
export function isAuthorizedWebhook(header: unknown, secret: string): boolean {
  if (typeof header !== 'string' || header.length === 0) return false;
  return timingSafeEqual(digest(header), digest(secret));
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}
