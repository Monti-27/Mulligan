import type { ServerEnv } from '@mulligan/schemas';
import { HermesService, type FeedUpdate } from './hermes.service.js';

/**
 * Talks to a real Hermes: HERMES_LIVE_URL=https://... [PYTH_API_KEY=...]. Skipped otherwise.
 * Checks the payload shapes and the "first update after t" lookup the executor relies on.
 */
const url = process.env.HERMES_LIVE_URL;
const SOL_USD = '0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d';

describe.skipIf(!url)('Hermes (live)', () => {
  const hermes = new HermesService({ PYTH_HERMES_URL: url ?? '', PYTH_API_KEY: process.env.PYTH_API_KEY ?? 'none' } as ServerEnv);

  it('returns the latest SOL/USD update as base64 with a parsed price', async () => {
    const [update] = await hermes.latest([SOL_USD]);
    expect(update?.parsed.id).toBe(SOL_USD.slice(2));
    expect(update?.updates[0]).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });

  it('finds the first update strictly after a past time', async () => {
    const after = Math.floor(Date.now() / 1000) - 20;
    const update = await hermes.firstAfter(SOL_USD, after);
    expect(update?.parsed.price.publish_time).toBeGreaterThan(after);
    expect(update?.parsed.price.publish_time).toBeLessThanOrEqual(after + 3);
  });

  it('streams updates', async () => {
    const got: FeedUpdate[] = [];
    const handle = await hermes.stream([SOL_USD], (u) => got.push(u), () => undefined);
    await vi.waitFor(() => expect(got.length).toBeGreaterThan(0), { timeout: 15_000 });
    handle.close();
    expect(got[0]?.parsed.price.expo).toBeLessThan(0);
  }, 20_000);
});
