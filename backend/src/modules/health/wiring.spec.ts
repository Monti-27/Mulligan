import { Global, type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { address, generateKeyPairSigner } from '@solana/kit';
import { HealthResponse, MarketsResponse, UserSummary } from '@mulligan/schemas';
import request from 'supertest';
import { configureHttpApp } from '../../common/http-setup.js';
import {
  APP_CONFIG,
  ContractsModule,
  PRICE_FEED,
  REDIS,
  SOLANA_CLIENT,
  STREAM_PUBLISHER,
} from '../../contracts/index.js';
import type {
  DecodedConfig,
  DecodedMarket,
} from '../../infra/solana/program-types.js';
import { MULLIGAN_PROGRAM } from '../../infra/solana/program-types.js';
import { AuthModule } from '../auth/auth.module.js';
import { FaucetModule } from '../faucet/faucet.module.js';
import { MarketsModule } from '../markets/markets.module.js';
import { PoolModule } from '../pool/pool.module.js';
import { PositionsModule } from '../positions/positions.module.js';
import { TradeModule } from '../trade/trade.module.js';
import { TxModule } from '../tx/tx.module.js';
import { UsersModule } from '../users/users.module.js';
import { HealthModule } from './health.module.js';

const PROGRAM = address('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz');
const MARKET = address('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
const WALLET = address('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');

const chainConfig = {
  admin: WALLET,
  executor: WALLET,
  rentPayer: WALLET,
  usdcMint: MARKET,
  openFeeBps: 10,
  closeFeeBps: 10,
  protocolShareBps: 2000,
  mulliganMarkupBps: 18_000,
  maxPriceAgeS: 30,
  maxFillDelayS: 20,
  cancelAfterS: 60,
  maxConfBps: 100,
  faucetAmount: 1_000_000_000n,
  faucetCooldownS: 3600,
  paused: false,
} satisfies DecodedConfig;

const market = {
  symbol: [83, 79, 76, 0, 0, 0, 0, 0],
  symbolLen: 3,
  feedId: new Uint8Array(32).fill(1),
  sigmaDailyBps: 331,
  sigmaFloorBps: 150,
  sigmaMaxStepBps: 2000,
  sigmaUpdatedAt: 1n,
  longOi: 0n,
  shortOi: 0n,
  maxOiBps: 5000,
  maxPositionUsd: 10n ** 10n,
  minCollateral: 10n ** 6n,
  minLeverageX10: 11,
  maxLeverageX10: 200,
  maintenanceBps: 50,
  maxProfitBps: 9000,
  mulliganWindows: [{ seconds: 600, sqrtDayFraction1e6: 83_333, enabled: true }],
} satisfies DecodedMarket;

/** Stands in for the global infra modules (config, solana, redis) and A3's price + stream. */
async function fakeInfra() {
  const gasSigner = await generateKeyPairSigner();
  const send = <T>(value: T) => ({ send: async () => value });
  @Global()
  @Module({
    providers: [
      {
        provide: APP_CONFIG,
        useValue: {
          GAS_WALLET_MIN_SOL: 1,
          PENDING_TX_TTL_S: 60,
          RATE_LIMIT_TRADES_PER_MIN: 30,
          RATE_LIMIT_FAUCET_PER_DAY: 3,
          PRIVY_APP_ID: 'app',
          PRIVY_APP_SECRET: 'secret',
          PRIVY_JWT_VERIFICATION_KEY: 'key',
        },
      },
      {
        provide: SOLANA_CLIENT,
        useValue: {
          gasSigner,
          programAddress: PROGRAM,
          rpc: {
            getSlot: () => send(123n),
            getBalance: () => send({ value: 2_000_000_000n }),
            getMultipleAccounts: (addresses: unknown[]) =>
              send({ value: addresses.map(() => null) }),
          },
        },
      },
      { provide: REDIS, useValue: { ping: async () => 'PONG' } },
      {
        provide: MULLIGAN_PROGRAM,
        useValue: {
          address: PROGRAM,
          fetchConfig: async () => chainConfig,
          listMarkets: async () => [{ address: MARKET, data: market }],
          fetchMarket: async () => market,
          fetchPool: async () => null,
          fetchUserAccount: async () => null,
          listPositions: async () => [],
        },
      },
      {
        provide: PRICE_FEED,
        useValue: {
          latest: () => ({
            priceE8: 15_000_000_000n,
            publishTime: Math.floor(Date.now() / 1000),
          }),
        },
      },
      { provide: STREAM_PUBLISHER, useValue: { publish: () => undefined } },
    ],
    exports: [
      APP_CONFIG,
      SOLANA_CLIENT,
      REDIS,
      MULLIGAN_PROGRAM,
      PRICE_FEED,
      STREAM_PUBLISHER,
    ],
  })
  class FakeInfraModule {}
  return FakeInfraModule;
}

describe('A2 module wiring', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        await fakeInfra(),
        ContractsModule,
        AuthModule,
        MarketsModule,
        PositionsModule,
        UsersModule,
        TradeModule,
        TxModule,
        FaucetModule,
        PoolModule,
        HealthModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureHttpApp(app, { CORS_ORIGINS: ['http://localhost:3000'] });
    await app.init();
  });

  afterAll(() => app.close());

  it('resolves every provider and serves GET /health', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    const health = HealthResponse.parse(res.body);
    expect(health.status).toBe('ok');
    expect(health.gasWalletLamports).toBe('2000000000');
    expect(health.executorLagSeconds).toBe(0);
    expect(Object.keys(health.checks).sort()).toEqual([
      'executor',
      'gasWallet',
      'hermes',
      'redis',
      'rpc',
    ]);
  });

  it('serves GET /markets with the public config only', async () => {
    const res = await request(app.getHttpServer()).get('/markets');
    expect(res.status).toBe(200);
    const body = MarketsResponse.parse(res.body);
    expect(body.markets[0]).toMatchObject({
      symbol: 'SOL',
      markPriceE8: '15000000000',
    });
    expect(res.body.config.admin).toBeUndefined();
  });

  it('serves a fresh wallet on GET /users/:wallet and validates params', async () => {
    const ok = await request(app.getHttpServer()).get(`/users/${WALLET}`);
    expect(ok.status).toBe(200);
    expect(UserSummary.parse(ok.body)).toMatchObject({
      nextNonce: '0',
      usdcBalance: '0',
    });

    const bad = await request(app.getHttpServer())
      .get('/positions')
      .query({ owner: 'not-an-address' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('invalid_request');
  });

  it('answers 503 not_initialized for GET /pool before init and 404 for an unknown route', async () => {
    const pool = await request(app.getHttpServer()).get('/pool');
    expect(pool.status).toBe(503);
    expect(pool.body.code).toBe('not_initialized');
    const missing = await request(app.getHttpServer()).get('/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('not_found');
  });
});
