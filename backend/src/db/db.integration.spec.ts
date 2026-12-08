import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { FeedEvent, Pool, Position, ServerEnv, StreamEvent } from '@mulligan/schemas';
import type { ChainReader } from '../contracts/index.js';
import { HeliusWebhookPayload } from '../infra/helius/helius-payload.js';
import { IndexerService } from '../modules/indexer/indexer.service.js';
import { PositionRepo } from '../modules/indexer/position.repo.js';
import { CandleRepo } from '../modules/price/candle.repo.js';
import type { Database } from './db.tokens.js';
import { FeedController } from '../modules/feed/feed.controller.js';
import { leaderboard } from './queries/leaderboard.js';
import * as schema from './schema.js';

/**
 * Runs against a migrated Postgres: TEST_DATABASE_URL=postgres://... (tables are truncated).
 * Skipped when the variable is not set.
 */
const url = process.env.TEST_DATABASE_URL;

const A = '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ';
const B = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';

const position = (address: string, owner: string, extra: Partial<Position>): Position => ({
  address,
  owner,
  market: '11111111111111111111111111111111',
  symbol: 'SOL',
  nonce: '0',
  side: 'long',
  status: 'open',
  collateral: '10000000',
  sizeUsd: '18446744073709551615', // u64::MAX survives the numeric round trip
  leverageX10: 50,
  entryPriceE8: '15000000000',
  openedAt: 1_700_000_000,
  mulliganWindowSeconds: 600,
  mulliganUntil: 1_700_000_600,
  mulliganPremium: '120000',
  mulliganCap: '10000000',
  requestedAt: 1_699_999_999,
  acceptablePriceE8: null,
  exitPriceE8: null,
  pnl: '-9223372036854775808',
  refund: '0',
  feesPaid: '0',
  closedAt: null,
  rejectReason: null,
  liquidationPriceE8: null,
  ...extra,
});

describe.skipIf(!url)('database (integration)', () => {
  let client: postgres.Sql;
  let db: Database;

  beforeAll(async () => {
    client = postgres(url ?? '', { onnotice: () => undefined });
    db = drizzle(client, { schema });
    await client`truncate positions, events, price_candles, pool_snapshots, users`;
  });
  afterAll(async () => {
    await client?.end();
  });

  it('upserts positions and dedupes feed events', async () => {
    const repo = new PositionRepo(db);
    const p = position('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz', A, {});
    await repo.upsert(p, 5);
    expect(await repo.statusOf(p.address)).toBe('open');
    await repo.upsert({ ...p, status: 'mulliganed', refund: '700' }, 6);
    expect(await repo.statusOf(p.address)).toBe('mulliganed');

    const event: FeedEvent = {
      id: `${p.address}:mulliganed`,
      kind: 'mulliganed',
      owner: A,
      position: p.address,
      symbol: 'SOL',
      side: 'long',
      amount: '700',
      txSignature: '5'.repeat(88),
      createdAt: 1_700_000_100,
    };
    expect(await repo.insertEvents([event], 6)).toEqual([event]);
    expect(await repo.insertEvents([event], 7)).toEqual([]);
    expect(await repo.recentEvents(10)).toEqual([event]);
  });

  it('ranks the leaderboard by money saved, counting auto-mulligan liquidations', async () => {
    const repo = new PositionRepo(db);
    await repo.upsert(position('So11111111111111111111111111111111111111112', A, { status: 'mulliganed', refund: '300' }), 1);
    await repo.upsert(position('SysvarC1ock11111111111111111111111111111111', B, { status: 'liquidated', refund: '5000' }), 1);
    await repo.upsert(position('Vote111111111111111111111111111111111111111', B, { status: 'closed' }), 1);
    await repo.upsert(position('Stake11111111111111111111111111111111111111', B, { status: 'rejected', refund: '0' }), 1);
    expect(await leaderboard(db, 10)).toEqual([
      { owner: B, totalRefunded: '5000', mulligans: 1, trades: 2 },
      { owner: A, totalRefunded: '1000', mulligans: 2, trades: 2 },
    ]);
  });

  it('merges candle upserts and reads closes in order', async () => {
    const repo = new CandleRepo(db);
    await repo.upsert('SOL', { time: 60, open: 10, high: 11, low: 9, close: 10.5 });
    await repo.upsert('SOL', { time: 60, open: 99, high: 12, low: 9.5, close: 10.8 });
    await repo.upsert('SOL', { time: 120, open: 10.8, high: 10.9, low: 10.1, close: 10.2 });
    expect(await repo.minutes('SOL', 0, 1000, 10)).toEqual([
      { time: 60, open: 10, high: 12, low: 9, close: 10.8 },
      { time: 120, open: 10.8, high: 10.9, low: 10.1, close: 10.2 },
    ]);
    expect(await repo.minutes('SOL', 0, 1000, 1)).toEqual([{ time: 120, open: 10.8, high: 10.9, low: 10.1, close: 10.2 }]);
    expect(await repo.closesSince('SOL', 100)).toEqual([{ minute: 120, close: 10.2 }]);
  });

  it('keeps one pool snapshot per minute', async () => {
    const repo = new PositionRepo(db);
    const pool = { totalAssets: '1', reserved: '2', premiumsEarned: '3', refundsPaid: '4', utilizationBps: 5 } as Pool;
    await repo.snapshotPool(pool, 60);
    await repo.snapshotPool({ ...pool, totalAssets: '9' }, 60);
    const rows = await db.select().from(schema.poolSnapshots);
    expect(rows).toEqual([{ ts: 60, assets: '9', reserved: '2', premiums: '3', refunds: '4', utilizationBps: 5 }]);
  });

  it('serves the latest pool reading per quarter hour in chronological order', async () => {
    const start = Math.floor(Date.now() / 900000) * 900 - 1800;
    const repo = new PositionRepo(db);
    const pool = { totalAssets: '9', reserved: '2', premiumsEarned: '3', refundsPaid: '4', utilizationBps: 5 } as Pool;
    for (const time of [start - 90000, start, start + 60, start + 900]) {
      await repo.snapshotPool(pool, time);
    }
    const result = await new FeedController(repo, db).history();
    expect(result.snapshots).toEqual([start + 60, start + 900].map(time => ({
      time, assets: '9', premiums: '3', refunds: '4',
    })));
  });

  it('indexes a webhook: re-reads the position, stores it, publishes position, feed and pool', async () => {
    const program = 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz';
    const address = 'Config1111111111111111111111111111111111111';
    const before = position(address, A, { status: 'pending_open', openedAt: null, entryPriceE8: null });
    const after = position(address, A, { status: 'open', sizeUsd: '50000000' });
    const repo = new PositionRepo(db);
    await repo.upsert(before, 1);
    const chain = {
      getPosition: vi.fn(async (a: string) => (a === address ? after : null)),
      getPool: vi.fn(async () => ({ totalAssets: '1', reserved: '0', premiumsEarned: '0', refundsPaid: '0', utilizationBps: 0 })),
    } as unknown as ChainReader;
    const published: StreamEvent[] = [];
    const indexer = new IndexerService(repo, chain, { publish: (e) => published.push(e) }, {
      PROGRAM_ID: program,
    } as ServerEnv);
    const payload = HeliusWebhookPayload.parse([
      {
        slot: 77,
        meta: { err: null },
        transaction: {
          signatures: ['6'.repeat(88)],
          message: {
            accountKeys: [B, address, program],
            header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 1 },
            instructions: [{ programIdIndex: 2, accounts: [0, 1] }],
          },
        },
      },
    ]);
    await expect(indexer.ingest(payload)).resolves.toEqual({ transactions: 1, positions: 1 });
    expect(await repo.statusOf(address)).toBe('open');
    expect(published.map((e) => e.type)).toEqual(['position', 'feed', 'pool']);
    expect(published[1]).toMatchObject({ data: { kind: 'opened', amount: '50000000', txSignature: '6'.repeat(88) } });
    // A replay (Helius retry, executor refresh) publishes the position again but no duplicate feed event.
    published.length = 0;
    await indexer.ingest(payload);
    expect(published.map((e) => e.type)).toEqual(['position', 'pool']);
  });
});
