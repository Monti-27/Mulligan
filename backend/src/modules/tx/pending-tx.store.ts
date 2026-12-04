import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from '@upstash/redis';
import type { ServerEnv } from '@mulligan/schemas';
import { z } from 'zod';
import { APP_CONFIG, REDIS, type TxKind } from '../../contracts/index.js';

const TX_KINDS = [
  'request_open',
  'request_close',
  'request_mulligan',
  'cancel_request',
  'faucet',
  'lp_deposit',
  'lp_withdraw',
] as const satisfies readonly TxKind[];

/** What the relayer remembers about a transaction it built and has not yet sent. */
export const PendingTx = z.object({
  txId: z.string().uuid(),
  /** base64 compiled message bytes: the exact bytes every signer signs. */
  message: z.string().min(1),
  /** base64 wire transaction with empty signature slots. */
  transaction: z.string().min(1),
  wallet: z.string().min(32),
  userId: z.string().min(1),
  kind: z.enum(TX_KINDS),
  position: z.string().nullable(),
  expiresAt: z.number().int(),
});
export type PendingTx = z.infer<typeof PendingTx>;

export const pendingKey = (txId: string) => `tx:pending:${txId}`;
export const submitLockKey = (txId: string) => `tx:submitted:${txId}`;

/** Redis-backed store, TTL PENDING_TX_TTL_S. */
@Injectable()
export class PendingTxStore {
  private readonly ttlS: number;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(APP_CONFIG) config: ServerEnv,
  ) {
    this.ttlS = config.PENDING_TX_TTL_S;
  }

  get ttlSeconds(): number {
    return this.ttlS;
  }

  async put(tx: PendingTx): Promise<void> {
    await this.redis.set(pendingKey(tx.txId), tx, { ex: this.ttlS });
  }

  async get(txId: string): Promise<PendingTx | null> {
    const raw = await this.redis.get<unknown>(pendingKey(txId));
    if (raw === null || raw === undefined) return null;
    const parsed = PendingTx.safeParse(
      typeof raw === 'string' ? JSON.parse(raw) : raw,
    );
    return parsed.success ? parsed.data : null;
  }

  /**
   * Idempotency: true for the first caller only. Claimed after the pending record was read, so
   * with the same TTL it always outlives that record.
   */
  async claimSubmit(txId: string): Promise<boolean> {
    const result = await this.redis.set(submitLockKey(txId), '1', {
      nx: true,
      ex: this.ttlS,
    });
    return result === 'OK';
  }

  /** Lets the user retry after a send that never reached the cluster. */
  async releaseSubmit(txId: string): Promise<void> {
    await this.redis.del(submitLockKey(txId));
  }
}
