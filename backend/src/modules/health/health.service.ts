import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from '@upstash/redis';
import type { HealthResponse, ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  CHAIN_READER,
  type ChainReader,
  PRICE_FEED,
  type PriceFeed,
  REDIS,
  SOLANA_CLIENT,
  type SolanaClient,
} from '../../contracts/index.js';

type Check = { ok: boolean; detail?: string };

const LAMPORTS_PER_SOL = 1_000_000_000;
const describe = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** GET /health: rpc, redis, oracle freshness, gas wallet balance and executor lag. */
@Injectable()
export class HealthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: ServerEnv,
    @Inject(SOLANA_CLIENT) private readonly solana: SolanaClient,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
  ) {}

  async check(): Promise<HealthResponse> {
    const [rpc, redis, gas, oracle, lag] = await Promise.all([
      this.rpcCheck(),
      this.redisCheck(),
      this.gasCheck(),
      this.oracleCheck(),
      this.executorLag(),
    ]);
    const checks: Record<string, Check> = {
      rpc,
      redis,
      hermes: oracle,
      gasWallet: gas.check,
      executor: lag.check,
    };
    return {
      status: Object.values(checks).every((c) => c.ok) ? 'ok' : 'degraded',
      checks,
      gasWalletLamports: gas.lamports,
      executorLagSeconds: lag.seconds,
    };
  }

  private async rpcCheck(): Promise<Check> {
    try {
      const slot = await this.solana.rpc
        .getSlot({ commitment: 'confirmed' })
        .send();
      return { ok: true, detail: `slot ${slot}` };
    } catch (error) {
      return { ok: false, detail: describe(error) };
    }
  }

  private async redisCheck(): Promise<Check> {
    try {
      await this.redis.ping();
      return { ok: true };
    } catch (error) {
      return { ok: false, detail: describe(error) };
    }
  }

  private async gasCheck(): Promise<{ check: Check; lamports: string | null }> {
    try {
      const { value } = await this.solana.rpc
        .getBalance(this.solana.gasSigner.address)
        .send();
      const minLamports = BigInt(
        Math.round(this.config.GAS_WALLET_MIN_SOL * LAMPORTS_PER_SOL),
      );
      const ok = value >= minLamports;
      return {
        check: {
          ok,
          detail: ok
            ? undefined
            : `below ${this.config.GAS_WALLET_MIN_SOL} SOL`,
        },
        lamports: value.toString(),
      };
    } catch (error) {
      return { check: { ok: false, detail: describe(error) }, lamports: null };
    }
  }

  /** Every market must have a price no older than the program's max_price_age_s. */
  private async oracleCheck(): Promise<Check> {
    try {
      const [config, markets] = await Promise.all([
        this.chain.getConfig(),
        this.chain.listMarkets(),
      ]);
      const now = Math.floor(Date.now() / 1000);
      const stale = markets
        .map((m) => ({ symbol: m.symbol, tick: this.prices.latest(m.symbol) }))
        .filter(
          ({ tick }) => !tick || now - tick.publishTime > config.maxPriceAgeS,
        )
        .map(({ symbol, tick }) =>
          tick
            ? `${symbol} ${now - tick.publishTime}s old`
            : `${symbol} no price`,
        );
      return stale.length === 0
        ? { ok: true }
        : { ok: false, detail: stale.join(', ') };
    } catch (error) {
      return { ok: false, detail: describe(error) };
    }
  }

  /** Age of the oldest request still waiting for the executor (0 when none). */
  private async executorLag(): Promise<{
    check: Check;
    seconds: number | null;
  }> {
    try {
      const [config, pending] = await Promise.all([
        this.chain.getConfig(),
        this.chain.listPositionsByStatus([
          'pending_open',
          'pending_close',
          'pending_mulligan',
        ]),
      ]);
      const now = Math.floor(Date.now() / 1000);
      const oldest = Math.min(now, ...pending.map((p) => p.requestedAt ?? now));
      const seconds = Math.max(0, now - oldest);
      const ok = seconds <= config.maxFillDelayS;
      return {
        check: {
          ok,
          detail: ok ? undefined : `oldest request waiting ${seconds}s`,
        },
        seconds,
      };
    } catch (error) {
      return { check: { ok: false, detail: describe(error) }, seconds: null };
    }
  }
}
