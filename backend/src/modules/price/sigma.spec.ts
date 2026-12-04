import { realizedSigmaDailyBps, type MinuteClose } from './sigma.js';

const series = (closes: number[], stepMinutes = 1): MinuteClose[] =>
  closes.map((close, i) => ({ minute: 1_700_000_040 + i * 60 * stepMinutes, close }));

describe('realizedSigmaDailyBps', () => {
  it('is null with fewer than two returns', () => {
    expect(realizedSigmaDailyBps([])).toBeNull();
    expect(realizedSigmaDailyBps(series([100, 101]))).toBeNull();
  });

  it('is 0 for a flat price', () => {
    expect(realizedSigmaDailyBps(series([100, 100, 100, 100]))).toBe(0);
  });

  it('is the sample stdev of 1-minute log returns scaled by sqrt(1440), in bps', () => {
    // Returns alternate +r, -r: mean 0, sample variance = n r^2 / (n - 1).
    const r = 0.001;
    const closes = [100];
    for (let i = 0; i < 4; i++) closes.push(closes[closes.length - 1]! * Math.exp(i % 2 === 0 ? r : -r));
    const expected = Math.round(Math.sqrt((4 * r * r) / 3) * Math.sqrt(1440) * 10_000);
    expect(realizedSigmaDailyBps(series(closes))).toBe(expected);
  });

  it('normalizes a return across a gap by sqrt(gap minutes)', () => {
    const r = 0.002;
    const oneMinute = series([100, 100 * Math.exp(r), 100, 100 * Math.exp(r)]);
    // Same per-minute volatility sampled every 4 minutes: returns are 2r, so after / sqrt(4) equal r.
    const fourMinutes = series([100, 100 * Math.exp(2 * r), 100, 100 * Math.exp(2 * r)], 4);
    expect(realizedSigmaDailyBps(fourMinutes)).toBe(realizedSigmaDailyBps(oneMinute));
  });

  it('matches a known daily figure: 5% daily vol is about 500 bps', () => {
    const perMinute = 0.05 / Math.sqrt(1440);
    const closes = [100];
    for (let i = 0; i < 1000; i++) closes.push(closes[closes.length - 1]! * Math.exp(i % 2 === 0 ? perMinute : -perMinute));
    expect(realizedSigmaDailyBps(series(closes))).toBe(500);
  });
});
