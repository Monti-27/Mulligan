import type { Candle } from '@mulligan/schemas';
import { aggregate, applyTick, bucketOf } from './candles.js';

const T0 = 1_700_000_040; // 1_700_000_040 is the start of a minute (divisible by 60)

describe('applyTick', () => {
  it('opens, widens and closes a minute candle', () => {
    let c = applyTick(undefined, T0 + 1, 100);
    c = applyTick(c, T0 + 20, 105);
    c = applyTick(c, T0 + 40, 95);
    c = applyTick(c, T0 + 59, 101);
    expect(c).toEqual({ time: T0, open: 100, high: 105, low: 95, close: 101 });
  });

  it('starts a new candle on the next minute', () => {
    const first = applyTick(undefined, T0 + 5, 100);
    const next = applyTick(first, T0 + 60, 102);
    expect(next).toEqual({ time: T0 + 60, open: 102, high: 102, low: 102, close: 102 });
  });
});

describe('aggregate', () => {
  const minute = (i: number, o: number, h: number, l: number, c: number): Candle => ({
    time: bucketOf(T0, 3600) + i * 60,
    open: o,
    high: h,
    low: l,
    close: c,
  });

  it('keeps 1m candles as they are', () => {
    const minutes = [minute(0, 1, 2, 0.5, 1.5), minute(1, 1.5, 3, 1, 2)];
    expect(aggregate(minutes, '1m')).toEqual(minutes);
  });

  it('builds 5m candles: first open, max high, min low, last close', () => {
    const minutes = [
      minute(0, 10, 11, 9, 10.5),
      minute(1, 10.5, 12, 10, 11),
      minute(4, 11, 11.5, 8, 9),
      minute(5, 9, 9.5, 8.5, 9.2),
      minute(9, 9.2, 10, 9, 9.9),
    ];
    const hour = bucketOf(T0, 3600);
    expect(aggregate(minutes, '5m')).toEqual([
      { time: hour, open: 10, high: 12, low: 8, close: 9 },
      { time: hour + 300, open: 9, high: 10, low: 8.5, close: 9.9 },
    ]);
  });

  it('buckets 15m and 1h on their boundaries', () => {
    const minutes = [minute(14, 1, 1, 1, 1), minute(15, 2, 2, 2, 2), minute(59, 3, 3, 3, 3), minute(60, 4, 4, 4, 4)];
    const hour = bucketOf(T0, 3600);
    expect(aggregate(minutes, '15m').map((c) => c.time)).toEqual([hour, hour + 900, hour + 2700, hour + 3600]);
    expect(aggregate(minutes, '1h')).toEqual([
      { time: hour, open: 1, high: 3, low: 1, close: 3 },
      { time: hour + 3600, open: 4, high: 4, low: 4, close: 4 },
    ]);
  });
});
