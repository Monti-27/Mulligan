import type { Instruction } from '@solana/kit';
import type { Redis } from '@upstash/redis';
import type { Market, Position, ServerEnv } from '@mulligan/schemas';
import type { ChainConfig, ChainReader, PriceFeed, SignedPriceUpdate } from '../../contracts/index.js';
import type { PythPosterService } from '../../infra/pyth/pyth-poster.service.js';
import type { IndexerService } from '../indexer/indexer.service.js';
import { FillLock, fillLockKey } from './fill-lock.js';
import { FillService } from './fill.service.js';
import type { WorkerProgram } from './worker-program.js';

const POSITION = 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz';
const OWNER = '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ';
const MARKET = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';
const PRICE_UPDATE = 'SysvarC1ock11111111111111111111111111111111';
const NOW = 1_700_000_000;
const REQUESTED_AT = NOW - 1;

/** SET NX PX / compare-and-delete over a Map, like Redis. */
class FakeRedis {
  readonly store = new Map<string, string>();
  async set(key: string, value: string, opts?: { nx?: boolean }) {
    if (opts?.nx && this.store.has(key)) return null;
    this.store.set(key, value);
    return 'OK';
  }
  async eval(_script: string, [key]: string[], [token]: string[]) {
    if (key && this.store.get(key) === token) {
      this.store.delete(key);
      return 1;
    }
    return 0;
  }
}

const pending = { address: POSITION, owner: OWNER, symbol: 'SOL', status: 'pending_open', requestedAt: REQUESTED_AT } as Position;
const config = { maxFillDelayS: 10, maxPriceAgeS: 30, cancelAfterS: 60, usdcMint: MARKET } as ChainConfig;
const market = { address: MARKET, symbol: 'SOL', feedId: `0x${'ef'.repeat(32)}` } as Market;
const update = (publishTime: number): SignedPriceUpdate => ({ updates: ['AAAA'], publishTime, priceE8: 15_000_000_000n });
const kitIx = { programAddress: POSITION, accounts: [], data: new Uint8Array([1]) } as unknown as Instruction;

function setup(publishTime: number, redis = new FakeRedis()) {
  const chain = {
    getPosition: vi.fn().mockResolvedValue(pending),
    getConfig: vi.fn().mockResolvedValue(config),
    getMarket: vi.fn().mockResolvedValue(market),
  } as unknown as ChainReader;
  const fetchUpdateAfter = vi.fn().mockResolvedValue(update(publishTime));
  const prices = { fetchUpdateAfter } as unknown as PriceFeed;
  const execute = vi.fn().mockResolvedValue(kitIx);
  const program = { execute } as unknown as WorkerProgram;
  const postAndConsume = vi.fn(async (_u: string[], _f: string, consumer: (a: string) => Promise<unknown>) => {
    await consumer(PRICE_UPDATE);
    return ['5'.repeat(88)];
  });
  const poster = { postAndConsume } as unknown as PythPosterService;
  const refreshPosition = vi.fn().mockResolvedValue(null);
  const indexer = { refreshPosition, refreshPool: vi.fn().mockResolvedValue(undefined) } as unknown as IndexerService;
  const env = { EXECUTOR_SCAN_MS: 1000 } as ServerEnv;
  const lock = new FillLock(redis as unknown as Redis);
  const service = new FillService(chain, prices, program, env, poster, lock, indexer);
  return { service, redis, fetchUpdateAfter, postAndConsume, execute, refreshPosition };
}

describe('FillService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW * 1000);
  });
  afterEach(() => vi.useRealTimers());

  it('fills with the first update published after requested_at', async () => {
    const { service, fetchUpdateAfter, postAndConsume, execute, refreshPosition } = setup(REQUESTED_AT + 1);
    await expect(service.fill(POSITION)).resolves.toBe('filled');
    expect(fetchUpdateAfter).toHaveBeenCalledWith('SOL', REQUESTED_AT, expect.any(Number));
    expect(postAndConsume).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith('open', expect.objectContaining({ priceUpdate: PRICE_UPDATE }));
    expect(refreshPosition).toHaveBeenCalledWith(POSITION, { signature: '5'.repeat(88) });
  });

  it.each([REQUESTED_AT, REQUESTED_AT - 5])('never fills with an update published at %i (<= requested_at)', async (t) => {
    const { service, postAndConsume, redis } = setup(t);
    await expect(service.fill(POSITION)).resolves.toBe('no_price');
    expect(postAndConsume).not.toHaveBeenCalled();
    expect(redis.store.has(fillLockKey(POSITION))).toBe(false); // released for the retry
  });

  it('never fills with an update after the fill window', async () => {
    const { service, postAndConsume } = setup(REQUESTED_AT + config.maxFillDelayS + 1);
    await expect(service.fill(POSITION)).resolves.toBe('no_price');
    expect(postAndConsume).not.toHaveBeenCalled();
  });

  it('fills a position once when two triggers race (in-process)', async () => {
    const { service, postAndConsume } = setup(REQUESTED_AT + 1);
    const outcomes = await Promise.all([service.fill(POSITION), service.fill(POSITION)]);
    expect(outcomes.sort()).toEqual(['busy', 'filled']);
    expect(postAndConsume).toHaveBeenCalledTimes(1);
  });

  it('the Redis lock blocks a second filler, and stays held after a fill', async () => {
    // Two FillService instances (e.g. an overlapping restart) sharing one Redis.
    const a = setup(REQUESTED_AT + 1);
    const b = setup(REQUESTED_AT + 1, a.redis);
    await expect(a.service.fill(POSITION)).resolves.toBe('filled');
    await expect(b.service.fill(POSITION)).resolves.toBe('locked');
    expect(a.postAndConsume).toHaveBeenCalledTimes(1);
    expect(b.postAndConsume).not.toHaveBeenCalled();
    expect(a.redis.store.has(fillLockKey(POSITION))).toBe(true);
  });

  it('a failed send releases the lock and backs off before retrying', async () => {
    const { service, postAndConsume, redis } = setup(REQUESTED_AT + 1);
    postAndConsume.mockRejectedValueOnce(new Error('blockhash not found'));
    await expect(service.fill(POSITION)).resolves.toBe('failed');
    expect(redis.store.has(fillLockKey(POSITION))).toBe(false);
    await expect(service.fill(POSITION)).resolves.toBe('backoff');
    vi.advanceTimersByTime(1000);
    await expect(service.fill(POSITION)).resolves.toBe('filled');
  });

  it('stops once the request can no longer be filled', async () => {
    const { service, postAndConsume } = setup(REQUESTED_AT + 1);
    vi.setSystemTime((REQUESTED_AT + config.cancelAfterS + 1) * 1000);
    await expect(service.fill(POSITION)).resolves.toBe('expired');
    await expect(service.fill(POSITION)).resolves.toBe('expired');
    expect(postAndConsume).not.toHaveBeenCalled();
  });
});
