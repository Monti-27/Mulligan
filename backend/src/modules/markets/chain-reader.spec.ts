import type { ModuleRef } from '@nestjs/core';
import { type Address, address } from '@solana/kit';
import { Market, Pool, Position, UserSummary } from '@mulligan/schemas';
import { liquidationPriceE8 } from '@mulligan/sdk';
import type { PriceFeed, SolanaClient } from '../../contracts/index.js';
import type {
  DecodedConfig,
  DecodedMarket,
  DecodedPool,
  DecodedPosition,
  MulliganProgram,
} from '../../infra/solana/program-types.js';
import {
  leverageFromSize,
  mapConfig,
  mapMarket,
  mapPool,
  mapPosition,
  mapUser,
  positionContext,
} from './account-mappers.js';
import { ChainReaderService } from './chain-reader.service.js';

const MARKET = address('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
const OWNER = address('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');
const POSITION = address('4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T');
const POOL = address('BPFLoaderUpgradeab1e11111111111111111111111');

const SOL_FEED = Uint8Array.from(
  Buffer.from(
    'ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d',
    'hex',
  ),
);

const config: DecodedConfig = {
  admin: OWNER,
  executor: OWNER,
  rentPayer: OWNER,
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
};

const market: DecodedMarket = {
  symbol: [83, 79, 76, 0, 0, 0, 0, 0],
  symbolLen: 3,
  feedId: SOL_FEED,
  sigmaDailyBps: 331,
  sigmaFloorBps: 150,
  sigmaMaxStepBps: 2000,
  sigmaUpdatedAt: 1_764_700_000n,
  longOi: 5_000_000_000n,
  shortOi: 0n,
  maxOiBps: 5000,
  maxPositionUsd: 10_000_000_000n,
  minCollateral: 1_000_000n,
  minLeverageX10: 11,
  maxLeverageX10: 200,
  maintenanceBps: 50,
  maxProfitBps: 9000,
  mulliganWindows: [
    { seconds: 600, sqrtDayFraction1e6: 83_333, enabled: true },
    { seconds: 3600, sqrtDayFraction1e6: 204_124, enabled: false },
    { seconds: 0, sqrtDayFraction1e6: 0, enabled: false },
    { seconds: 0, sqrtDayFraction1e6: 0, enabled: false },
  ],
};

const openLong: DecodedPosition = {
  owner: OWNER,
  market: MARKET,
  nonce: 7n,
  side: 0,
  status: 1,
  collateral: 100_000_000n,
  sizeUsd: 500_000_000n,
  entryPrice: 15_000_000_000n,
  openedAt: 1_764_700_100n,
  mulliganWindowIndex: 0,
  mulliganUntil: 1_764_700_700n,
  mulliganPremium: 990_000n,
  mulliganCap: 100_000_000n,
  reserved: 550_000_000n,
  pending: 0,
  requestedAt: 1_764_700_095n,
  acceptablePrice: 15_100_000_000n,
  escrow: 0n,
  exitPrice: 0n,
  pnl: 0n,
  refund: 0n,
  feesPaid: 500_000n,
  closedAt: 0n,
  rejectReason: 0,
};

const pool: DecodedPool = {
  vault: MARKET,
  lpMint: OWNER,
  totalAssets: 1_000_000_000_000n,
  reserved: 250_000_000_000n,
  escrow: 1_000_000n,
  collateralLocked: 100_000_000n,
  protocolFees: 2_000n,
  feesEarned: 10_000n,
  premiumsEarned: 990_000n,
  refundsPaid: 0n,
  maxUtilizationBps: 8000,
};

describe('account mappers', () => {
  it('maps a market: symbol, feed id hex, configured windows only, mark price', () => {
    const mapped = mapMarket(MARKET, market, 14_987_654_321n);
    expect(Market.parse(mapped)).toEqual(mapped);
    expect(mapped.symbol).toBe('SOL');
    expect(mapped.feedId).toBe(
      '0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d',
    );
    expect(mapped.mulliganWindows).toEqual([
      { index: 0, seconds: 600, enabled: true },
      { index: 1, seconds: 3600, enabled: false },
    ]);
    expect(mapped.markPriceE8).toBe('14987654321');
    expect(mapped.longOi).toBe('5000000000');
    expect(mapMarket(MARKET, market, null).markPriceE8).toBeNull();
  });

  it('maps an open long with its mulligan window and SDK liquidation price', () => {
    const mapped = mapPosition(
      POSITION,
      openLong,
      positionContext(market, config),
    );
    expect(Position.parse(mapped)).toEqual(mapped);
    const expectedLiq = liquidationPriceE8({
      side: 'long',
      collateral: openLong.collateral,
      size: openLong.sizeUsd,
      entryE8: openLong.entryPrice,
      closeFeeBps: config.closeFeeBps,
      maintenanceBps: market.maintenanceBps,
    });
    expect(mapped).toMatchObject({
      address: POSITION,
      symbol: 'SOL',
      nonce: '7',
      side: 'long',
      status: 'open',
      leverageX10: 50,
      entryPriceE8: '15000000000',
      mulliganWindowSeconds: 600,
      mulliganUntil: 1_764_700_700,
      exitPriceE8: null,
      closedAt: null,
      rejectReason: null,
      liquidationPriceE8: expectedLiq.toString(),
    });
    expect(expectedLiq).toBeGreaterThan(0n);
    expect(expectedLiq).toBeLessThan(openLong.entryPrice);
  });

  it('maps a rejected short with no mulligan: reason, no liquidation price, negative pnl as string', () => {
    const rejected = mapPosition(
      POSITION,
      {
        ...openLong,
        side: 1,
        status: 7,
        mulliganWindowIndex: 255,
        mulliganUntil: 0n,
        entryPrice: 0n,
        rejectReason: 1,
        pnl: -42n,
      },
      positionContext(market, config),
    );
    expect(Position.parse(rejected)).toEqual(rejected);
    expect(rejected).toMatchObject({
      side: 'short',
      status: 'rejected',
      mulliganWindowSeconds: null,
      mulliganUntil: null,
      entryPriceE8: null,
      rejectReason: 'slippage',
      pnl: '-42',
      liquidationPriceE8: null,
    });
  });

  it('recovers leverage exactly from the floored size', () => {
    for (const lev of [11n, 15n, 20n, 33n, 200n]) {
      for (const collateral of [1_000_000n, 1_234_567n, 99_999_999n]) {
        expect(leverageFromSize(collateral, (collateral * lev) / 10n)).toBe(
          Number(lev),
        );
      }
    }
  });

  it('maps pool utilization, config and a user with and without an account', () => {
    const mappedPool = mapPool(POOL, pool, 990_000_000_000n);
    expect(Pool.parse(mappedPool)).toEqual(mappedPool);
    expect(mappedPool.utilizationBps).toBe(2500);
    expect(mappedPool.lpSupply).toBe('990000000000');
    expect(mapPool(POOL, { ...pool, totalAssets: 0n }, 0n).utilizationBps).toBe(
      0,
    );

    expect(mapConfig(config)).toMatchObject({
      faucetAmount: '1000000000',
      rentPayer: OWNER,
      paused: false,
    });

    const fresh = mapUser(OWNER, null, { usdc: 0n, lp: 0n }, 3600);
    expect(UserSummary.parse(fresh)).toEqual(fresh);
    expect(fresh).toMatchObject({
      nextNonce: '0',
      lastFaucetAt: null,
      canFaucetAt: 0,
      trades: 0,
    });

    const user = mapUser(
      OWNER,
      {
        owner: OWNER,
        nextNonce: 8n,
        lastFaucetAt: 1_764_700_000n,
        trades: 8,
        mulligans: 2,
        totalRefunded: 5_000_000n,
      },
      { usdc: 123n, lp: 45n },
      3600,
    );
    expect(user).toMatchObject({
      nextNonce: '8',
      usdcBalance: '123',
      lpBalance: '45',
      canFaucetAt: 1_764_703_600,
      mulligans: 2,
    });
  });
});

describe('ChainReaderService', () => {
  const listPositions = vi.fn(async () => [
    { address: POSITION, data: openLong },
    {
      address: OWNER as Address,
      data: { ...openLong, nonce: 9n, status: 4, exitPrice: 15_500_000_000n },
    },
  ]);
  const program = {
    address: address('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz'),
    fetchConfig: vi.fn(async () => config),
    listMarkets: vi.fn(async () => [{ address: MARKET, data: market }]),
    fetchMarket: vi.fn(async () => market),
    listPositions,
  } as unknown as MulliganProgram;
  const feed = {
    latest: vi.fn(() => ({ priceE8: 15_123_000_000n })),
  } as unknown as PriceFeed;
  const moduleRef = { get: vi.fn(() => feed) } as unknown as ModuleRef;
  const reader = new ChainReaderService({} as SolanaClient, program, moduleRef);

  it('lists markets with the live mark from PRICE_FEED', async () => {
    const [sol] = await reader.listMarkets();
    expect(sol).toMatchObject({ symbol: 'SOL', markPriceE8: '15123000000' });
  });

  it('lists an owner position set newest first, filtered by owner memcmp', async () => {
    const positions = await reader.listPositionsByOwner(OWNER);
    expect(listPositions).toHaveBeenCalledWith({ owner: OWNER });
    expect(positions.map((p) => [p.nonce, p.status])).toEqual([
      ['9', 'closed'],
      ['7', 'open'],
    ]);
    expect(positions[0]!.liquidationPriceE8).toBeNull();
  });

  it('queries one status byte per requested status', async () => {
    await reader.listPositionsByStatus([
      'pending_open',
      'pending_mulligan',
      'pending_open',
    ]);
    expect(listPositions).toHaveBeenCalledWith({ status: 0 });
    expect(listPositions).toHaveBeenCalledWith({ status: 3 });
  });
});
