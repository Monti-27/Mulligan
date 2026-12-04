import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { address } from '@solana/kit';
import { type Market, QuoteResponse } from '@mulligan/schemas';
import request from 'supertest';
import { configureHttpApp } from '../../common/http-setup.js';
import {
  type ChainConfig,
  CHAIN_READER,
  PRICE_FEED,
} from '../../contracts/index.js';
import { MULLIGAN_PROGRAM } from '../../infra/solana/program-types.js';
import { ACCESS_TOKEN_VERIFIER } from '../auth/access-token-verifier.js';
import { PrivyAuthGuard } from '../auth/privy-auth.guard.js';
import { RateLimitGuard, RateLimitService } from '../auth/rate-limit.js';
import { TxBuilderService } from '../tx/tx-builder.service.js';
import { TradeController } from './trade.controller.js';
import { TradeService } from './trade.service.js';

const config: ChainConfig = {
  admin: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  executor: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  rentPayer: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  usdcMint: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  openFeeBps: 10,
  closeFeeBps: 10,
  protocolShareBps: 2000,
  mulliganMarkupBps: 18_000,
  maxPriceAgeS: 30,
  maxFillDelayS: 20,
  cancelAfterS: 60,
  maxConfBps: 100,
  faucetAmount: '1000000000',
  faucetCooldownS: 3600,
  paused: false,
};

const market: Market = {
  address: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
  symbol: 'SOL',
  feedId: `0x${'ef'.repeat(32)}`,
  sigmaDailyBps: 331,
  sigmaUpdatedAt: 1_764_700_000,
  longOi: '0',
  shortOi: '0',
  maxOiBps: 5000,
  maxPositionUsd: '10000000000',
  minCollateral: '1000000',
  minLeverageX10: 11,
  maxLeverageX10: 200,
  maintenanceBps: 50,
  maxProfitBps: 9000,
  mulliganWindows: [
    { index: 0, seconds: 600, enabled: true },
    { index: 1, seconds: 3600, enabled: true },
  ],
  markPriceE8: null,
};

describe('POST /trade/quote', () => {
  let app: INestApplication;
  const latest = vi.fn(() => ({
    symbol: 'SOL',
    priceE8: 15_000_000_000n,
    confE8: 1n,
    publishTime: 1,
    price: 150,
  }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TradeController],
      providers: [
        TradeService,
        {
          provide: CHAIN_READER,
          useValue: {
            getConfig: async () => config,
            getMarket: async (s: string) => (s === 'SOL' ? market : null),
          },
        },
        { provide: PRICE_FEED, useValue: { latest } },
        {
          provide: MULLIGAN_PROGRAM,
          useValue: {
            address: address('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz'),
          },
        },
        { provide: TxBuilderService, useValue: { build: vi.fn() } },
        {
          provide: ACCESS_TOKEN_VERIFIER,
          useValue: {
            verify: vi.fn(async () => Promise.reject(new Error('no'))),
          },
        },
        { provide: RateLimitService, useValue: { check: vi.fn() } },
        PrivyAuthGuard,
        RateLimitGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureHttpApp(app, { CORS_ORIGINS: ['http://localhost:3000'] });
    await app.init();
  });

  afterAll(() => app.close());

  const valid = {
    symbol: 'SOL',
    side: 'long',
    collateral: '100000000',
    leverageX10: 50,
    mulliganWindowIndex: 0,
  };

  it('rejects malformed input with invalid_request and per-field details', async () => {
    const res = await request(app.getHttpServer())
      .post('/trade/quote')
      .send({
        symbol: 'sol',
        side: 'up',
        collateral: 100,
        leverageX10: '50',
        mulliganWindowIndex: 9,
      });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('invalid_request');
    const paths = (res.body.details as { path: string }[]).map((d) => d.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        'symbol',
        'side',
        'collateral',
        'leverageX10',
        'mulliganWindowIndex',
      ]),
    );
  });

  it('rejects a missing mulliganWindowIndex (must be explicit null for no mulligan)', async () => {
    const { mulliganWindowIndex: _omit, ...rest } = valid;
    const res = await request(app.getHttpServer())
      .post('/trade/quote')
      .send(rest);
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([
      expect.objectContaining({ path: 'mulliganWindowIndex' }),
    ]);
  });

  it('quotes a valid trade at the PRICE_FEED mark', async () => {
    const res = await request(app.getHttpServer())
      .post('/trade/quote')
      .send(valid);
    expect(res.status).toBe(200);
    const quote = QuoteResponse.parse(res.body);
    expect(quote.sizeUsd).toBe('500000000');
    expect(quote.openFee).toBe('500000');
    expect(quote.mulliganWindowSeconds).toBe(600);
    expect(quote.entryPriceEstimateE8).toBe('15000000000');
    expect(BigInt(quote.totalCost)).toBe(
      BigInt(valid.collateral) +
        BigInt(quote.openFee) +
        BigInt(quote.mulliganPremium),
    );
    expect(BigInt(quote.mulliganPremium)).toBeGreaterThan(0n);
  });

  it('maps a market rule violation to the program error code', async () => {
    const res = await request(app.getHttpServer())
      .post('/trade/quote')
      .send({ ...valid, leverageX10: 500 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('leverage_out_of_range');
  });

  it('answers 404 for an unknown market and 503 without a live price', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/trade/quote')
      .send({ ...valid, symbol: 'BTC' });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('market_not_found');

    latest.mockReturnValueOnce(null as never);
    const noPrice = await request(app.getHttpServer())
      .post('/trade/quote')
      .send(valid);
    expect(noPrice.status).toBe(503);
    expect(noPrice.body.code).toBe('price_unavailable');
  });

  it('requires auth on /trade/open', async () => {
    const res = await request(app.getHttpServer()).post('/trade/open').send({});
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('unauthorized');
  });
});
