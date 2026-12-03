import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  UseGuards,
} from '@nestjs/common';
import type { AppRequest } from '../../common/request-context.js';
import { PrivyAuthGuard } from './privy-auth.guard.js';
import {
  type RateLimitBucket,
  RateLimitBucketMeta,
  RateLimitGuard,
} from './rate-limit.js';

/** Marks a route as `auth: true` in ApiRoutes, optionally rate limited per Privy user. */
export function Authed(options: { rateLimit?: RateLimitBucket } = {}) {
  return options.rateLimit
    ? applyDecorators(
        RateLimitBucketMeta(options.rateLimit),
        UseGuards(PrivyAuthGuard, RateLimitGuard),
      )
    : applyDecorators(UseGuards(PrivyAuthGuard));
}

/** The Privy user id set by PrivyAuthGuard. */
export const UserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const userId = ctx.switchToHttp().getRequest<AppRequest>().userId;
    if (!userId)
      throw new Error('UserId used on a route without PrivyAuthGuard');
    return userId;
  },
);
