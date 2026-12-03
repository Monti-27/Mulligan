import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Ratelimit } from '@upstash/ratelimit';
import type { Redis } from '@upstash/redis';
import type { Response } from 'express';
import type { ServerEnv } from '@mulligan/schemas';
import { ApiException } from '../../common/api-exception.js';
import type { AppRequest } from '../../common/request-context.js';
import { APP_CONFIG, REDIS } from '../../contracts/index.js';

export type RateLimitBucket = 'trades' | 'faucet';

export const RATE_LIMIT_BUCKET = Symbol('RATE_LIMIT_BUCKET');
export const RateLimitBucketMeta = (bucket: RateLimitBucket) =>
  SetMetadata(RATE_LIMIT_BUCKET, bucket);

export interface RateLimitResult {
  success: boolean;
  /** Unix ms when the window resets. */
  reset: number;
}

/** Per-user limits backed by Upstash (sliding windows sized from env). */
@Injectable()
export class RateLimitService {
  private readonly limiters: Record<RateLimitBucket, Ratelimit>;

  constructor(
    @Inject(REDIS) redis: Redis,
    @Inject(APP_CONFIG) config: ServerEnv,
  ) {
    this.limiters = {
      trades: new Ratelimit({
        redis,
        prefix: 'mulligan:rl:trades',
        limiter: Ratelimit.slidingWindow(
          config.RATE_LIMIT_TRADES_PER_MIN,
          '1 m',
        ),
      }),
      faucet: new Ratelimit({
        redis,
        prefix: 'mulligan:rl:faucet',
        limiter: Ratelimit.slidingWindow(
          config.RATE_LIMIT_FAUCET_PER_DAY,
          '1 d',
        ),
      }),
    };
  }

  async check(
    bucket: RateLimitBucket,
    userId: string,
  ): Promise<RateLimitResult> {
    const { success, reset } = await this.limiters[bucket].limit(userId);
    return { success, reset };
  }
}

/** Applies the route's bucket to the authenticated user. Must run after PrivyAuthGuard. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const bucket = this.reflector.getAllAndOverride<
      RateLimitBucket | undefined
    >(RATE_LIMIT_BUCKET, [context.getHandler(), context.getClass()]);
    if (!bucket) return true;
    const http = context.switchToHttp();
    const req = http.getRequest<AppRequest>();
    if (!req.userId)
      throw new ApiException(
        'unauthorized',
        'Sign in first',
        HttpStatus.UNAUTHORIZED,
      );
    const result = await this.limits.check(bucket, req.userId);
    if (result.success) return true;
    const retryAfterS = Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000),
    );
    http.getResponse<Response>().setHeader('Retry-After', String(retryAfterS));
    throw new ApiException(
      'rate_limited',
      bucket === 'faucet'
        ? 'Faucet limit reached for today'
        : 'Too many trades, slow down',
      HttpStatus.TOO_MANY_REQUESTS,
      { retryAfterS },
    );
  }
}
