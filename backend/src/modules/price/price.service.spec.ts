import type { Market, ServerEnv } from '@mulligan/schemas';
import type { ChainReader, StreamPublisher } from '../../contracts/index.js';
import type { FeedUpdate, HermesService } from '../../infra/pyth/hermes.service.js';
import type { CandleRepo } from './candle.repo.js';
import { PriceService } from './price.service.js';

const FEED = 'ef'.repeat(32);
const market = { symbol: 'SOL', feedId: `0x${FEED}` } as Market;
const AFTER = 1_700_000_000;

const feedUpdate = (publishTime: number): FeedUpdate => ({
  parsed: { id: FEED, price: { price: '15012345678', conf: '1234567', expo: -8, publish_time: publishTime } },
  updates: [`update-${publishTime}`],
});

async function setup(hermes: Partial<HermesService>) {
  const chain = { listMarkets: vi.fn().mockResolvedValue([market]) } as unknown as ChainReader;
  const publisher: StreamPublisher = { publish: vi.fn() };
  const service = new PriceService(
    {
      stream: vi.fn().mockResolvedValue({ close: vi.fn(), closed: false }),
      ...hermes,
    } as unknown as HermesService,
    {} as CandleRepo,
    chain,
    publisher,
    { SIGMA_WINDOW_MINUTES: 1440 } as ServerEnv,
  );
  service.onApplicationBootstrap();
  await vi.waitFor(() => expect(service.hasSymbol('SOL')).toBe(true));
  return service;
}

describe('PriceService.fetchUpdateAfter', () => {
  it('returns the first update strictly after the request, with e8 prices', async () => {
    const firstAfter = vi.fn().mockResolvedValue(feedUpdate(AFTER + 1));
    const service = await setup({ firstAfter });
    const got = await service.fetchUpdateAfter('SOL', AFTER, 1000);
    expect(firstAfter).toHaveBeenCalledWith(`0x${FEED}`, AFTER);
    expect(got).toEqual({ updates: [`update-${AFTER + 1}`], publishTime: AFTER + 1, priceE8: 15_012_345_678n });
  });

  it('never returns an update published at or before the request', async () => {
    const firstAfter = vi.fn().mockResolvedValue(feedUpdate(AFTER));
    const latestAfter = vi.fn().mockResolvedValue(feedUpdate(AFTER - 3));
    const service = await setup({ firstAfter, latestAfter });
    await expect(service.fetchUpdateAfter('SOL', AFTER, 50)).resolves.toBeNull();
    expect(firstAfter).toHaveBeenCalled();
  });

  it('falls back to the latest update when the timestamp lookup has nothing', async () => {
    const firstAfter = vi.fn().mockResolvedValue(null);
    const latestAfter = vi.fn().mockResolvedValue(feedUpdate(AFTER + 4));
    const service = await setup({ firstAfter, latestAfter });
    await expect(service.fetchUpdateAfter('SOL', AFTER, 1000)).resolves.toMatchObject({ publishTime: AFTER + 4 });
  });

  it('is null for a symbol without a market', async () => {
    const service = await setup({});
    await expect(service.fetchUpdateAfter('BTC', AFTER, 10)).resolves.toBeNull();
  });
});
