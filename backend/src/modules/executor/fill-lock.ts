import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from '@upstash/redis';
import { REDIS } from '../../contracts/index.js';

/** SPEC section 5: `lock:fill:{position}`, 15 s. Shared by fills and liquidations. */
export const FILL_LOCK_TTL_MS = 15_000;

const RELEASE_IF_OWNER =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

export function fillLockKey(position: string): string {
  return `lock:fill:${position}`;
}

@Injectable()
export class FillLock {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** SET NX PX: returns the owner token, or null when another attempt holds the lock. */
  async acquire(position: string): Promise<string | null> {
    const token = randomUUID();
    const ok = await this.redis.set(fillLockKey(position), token, { nx: true, px: FILL_LOCK_TTL_MS });
    return ok === 'OK' ? token : null;
  }

  /** Deletes the lock only if this attempt still owns it (it may have expired and moved on). */
  async release(position: string, token: string): Promise<void> {
    await this.redis.eval(RELEASE_IF_OWNER, [fillLockKey(position)], [token]);
  }
}
