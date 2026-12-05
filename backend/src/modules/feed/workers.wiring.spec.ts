import { Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { generateKeyPairSigner } from '@solana/kit';
import type { FeedEvent, Market } from '@mulligan/schemas';
import request from 'supertest';
import { configureHttpApp } from '../../common/http-setup.js';
import {
  APP_CONFIG,
  CHAIN_READER,
  ContractsModule,
  PRICE_FEED,
  REDIS,
  SOLANA_CLIENT,
  STREAM_PUBLISHER,
  type StreamPublisher,
} from '../../contracts/index.js';
import { DbModule } from '../../db/db.module.js';
import { ExecutorModule } from '../executor/executor.module.js';
import { IndexerModule } from '../indexer/indexer.module.js';
import { KeeperModule } from '../keeper/keeper.module.js';
import { PriceModule } from '../price/price.module.js';
import { PriceService } from '../price/price.service.js';
import { StreamModule } from '../stream/stream.module.js';
import { StreamService } from '../stream/stream.service.js';
import { FeedModule } from './feed.module.js';

const OWNER = '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ';
const market = { address: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin', symbol: 'SOL', feedId: `0x${'ef'.repeat(32)}` } as Market;
const feedEvent: FeedEvent = {
  id: 'p:opened',
  kind: 'opened',
  owner: OWNER,
  position: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  symbol: 'SOL',
  side: 'long',
  amount: '50000000',
  txSignature: null,
  createdAt: 1_700_000_000,
};

/** Stands in for A2's global infra (config, solana, redis) and the markets module's CHAIN_READER. */
async function fakeInfra() {
  const executorSigner = await generateKeyPairSigner();
  @Global()
  @Module({
    providers: [
      {
        provide: APP_CONFIG,
        useValue: {
          PROGRAM_ID: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
          HELIUS_WEBHOOK_SECRET: 'a-very-long-webhook-secret-123',
          PYTH_HERMES_URL: 'http://127.0.0.1:9/',
          PYTH_API_KEY: 'test',
          DATABASE_URL: 'postgres://user:pass@127.0.0.1:9/db',
          CORS_ORIGINS: ['http://localhost:3100'],
          EXECUTOR_SCAN_MS: 60_000,
          KEEPER_SIGMA_MS: 60_000,
          KEEPER_SWEEP_MS: 60_000,
          SIGMA_WINDOW_MINUTES: 1440,
        },
      },
      { provide: SOLANA_CLIENT, useValue: { executorSigner, programAddress: market.address } },
      { provide: REDIS, useValue: {} },
      {
        provide: CHAIN_READER,
        useValue: {
          listMarkets: async () => [market],
          getConfig: async () => ({ closeFeeBps: 10 }),
          listPositionsByStatus: async () => [],
          getPosition: async () => null,
        },
      },
    ],
    exports: [APP_CONFIG, SOLANA_CLIENT, REDIS, CHAIN_READER],
  })
  class FakeInfraModule {}
  return FakeInfraModule;
}

describe('A3 module wiring', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        await fakeInfra(),
        ContractsModule,
        DbModule,
        StreamModule,
        PriceModule,
        IndexerModule,
        FeedModule,
        ExecutorModule,
        KeeperModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureHttpApp(app, { CORS_ORIGINS: ['http://localhost:3100'] });
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('provides PRICE_FEED and STREAM_PUBLISHER globally', () => {
    expect(app.get(PRICE_FEED)).toBeDefined();
    expect(app.get(STREAM_PUBLISHER)).toBeDefined();
  });

  it('streams routed events as SSE (event: type, data: StreamEvent JSON)', async () => {
    const abort = new AbortController();
    const res = await fetch(`${baseUrl}/stream?channels=feed,positions:${OWNER}`, { signal: abort.signal });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const publisher = app.get<StreamPublisher>(STREAM_PUBLISHER);
    await vi.waitFor(() => expect(app.get(StreamService).connections).toBe(1));
    publisher.publish({ type: 'pool', data: {} as never }); // not subscribed
    publisher.publish({ type: 'feed', data: feedEvent });
    let text = '';
    while (!text.includes('data: ')) {
      const { value, done } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }
    abort.abort();
    expect(text).toContain('event: feed\n');
    expect(text).toContain(`data: ${JSON.stringify({ type: 'feed', data: feedEvent })}\n`);
    expect(text).not.toContain('event: pool');
  });

  it('rejects bad stream channels with 400', async () => {
    await request(app.getHttpServer()).get('/stream?channels=prices:SOL').expect(400);
    await request(app.getHttpServer()).get('/stream').expect(400);
  });

  it('rejects webhooks without the shared secret with 401', async () => {
    await request(app.getHttpServer()).post('/webhooks/helius').send([]).expect(401);
    await request(app.getHttpServer())
      .post('/webhooks/helius')
      .set('authorization', 'nope')
      .send([])
      .expect(401);
  });

  it('validates price history params and knows its markets', async () => {
    await vi.waitFor(() => expect(app.get(PriceService).hasSymbol('SOL')).toBe(true));
    await request(app.getHttpServer()).get('/price/SOL/history?resolution=2m').expect(400);
    await request(app.getHttpServer()).get('/price/sol/history').expect(400);
    await request(app.getHttpServer()).get('/price/BTC/history').expect(404);
  });
});
