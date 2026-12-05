import type { MessageEvent } from '@nestjs/common';
import type { Position, StreamEvent } from '@mulligan/schemas';
import { channelFor } from './routing.js';
import { StreamService } from './stream.service.js';

const OWNER = '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ';
const OTHER = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';

const position = (owner: string): Position => ({
  address: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  owner,
  market: '11111111111111111111111111111111',
  symbol: 'SOL',
  nonce: '0',
  side: 'long',
  status: 'open',
  collateral: '10000000',
  sizeUsd: '50000000',
  leverageX10: 50,
  entryPriceE8: '15000000000',
  openedAt: 1_700_000_000,
  mulliganWindowSeconds: 600,
  mulliganUntil: 1_700_000_600,
  mulliganPremium: '120000',
  mulliganCap: '10000000',
  requestedAt: 1_699_999_999,
  acceptablePriceE8: '15100000000',
  exitPriceE8: null,
  pnl: '0',
  refund: '0',
  feesPaid: '50000',
  closedAt: null,
  rejectReason: null,
  liquidationPriceE8: '12345678900',
});

const price = (symbol: string): StreamEvent => ({
  type: 'price',
  data: { symbol, priceE8: '15000000000', confE8: '1000000', price: 150, publishTime: 1_700_000_000 },
});
const tx = (wallet: string): StreamEvent => ({
  type: 'tx',
  data: {
    txId: '0b9e1f3c-1d2a-4f5e-8a7b-9c0d1e2f3a4b',
    wallet,
    signature: '5'.repeat(88),
    status: 'confirmed',
  },
});

describe('channelFor (SPEC routing)', () => {
  it('routes every event type to its channel', () => {
    expect(channelFor(price('SOL'))).toBe('price:SOL');
    expect(channelFor({ type: 'position', data: position(OWNER) })).toBe(`positions:${OWNER}`);
    expect(channelFor(tx(OWNER))).toBe(`positions:${OWNER}`);
    expect(channelFor({ type: 'pool', data: {} as never })).toBe('pool');
    expect(channelFor({ type: 'feed', data: {} as never })).toBe('feed');
  });
});

describe('StreamService.subscribe', () => {
  afterEach(() => vi.useRealTimers());

  it('delivers only events on the requested channels, with event = type and the StreamEvent as data', () => {
    const service = new StreamService();
    const got: MessageEvent[] = [];
    const sub = service.subscribe(['price:SOL', `positions:${OWNER}`]).subscribe((m) => got.push(m));

    service.publish(price('SOL'));
    service.publish(price('BTC'));
    service.publish({ type: 'position', data: position(OWNER) });
    service.publish({ type: 'position', data: position(OTHER) });
    service.publish(tx(OWNER));
    service.publish(tx(OTHER));
    service.publish({ type: 'pool', data: {} as never });
    sub.unsubscribe();

    expect(got.map((m) => m.type)).toEqual(['price', 'position', 'tx']);
    expect(got[0]?.data).toEqual(price('SOL'));
    expect(got[1]?.data).toMatchObject({ type: 'position', data: { owner: OWNER } });
  });

  it('sends a heartbeat comment and cleans up on disconnect', () => {
    vi.useFakeTimers();
    const service = new StreamService();
    const got: MessageEvent[] = [];
    const sub = service.subscribe(['feed'], 15_000).subscribe((m) => got.push(m));
    expect(service.connections).toBe(1);

    vi.advanceTimersByTime(30_000);
    expect(got).toEqual([{ comment: 'heartbeat' }, { comment: 'heartbeat' }]);

    sub.unsubscribe();
    expect(service.connections).toBe(0);
    vi.advanceTimersByTime(30_000);
    expect(got).toHaveLength(2);
  });
});
