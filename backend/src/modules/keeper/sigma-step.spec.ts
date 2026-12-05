import { maxSigmaStep, nextSigma } from './sigma-step.js';

describe('maxSigmaStep (program sigma_step_ok)', () => {
  it('is ceil(old * max_step_bps / 10_000)', () => {
    expect(maxSigmaStep(331, 2000)).toBe(67); // 66.2 -> 67
    expect(maxSigmaStep(500, 2000)).toBe(100);
    expect(maxSigmaStep(0, 2000)).toBe(0);
  });
});

describe('nextSigma', () => {
  const base = { current: 331, floor: 200, maxStepBps: 2000 };

  it('moves to the realized value when within one step', () => {
    expect(nextSigma({ ...base, realized: 360 })).toBe(360);
    expect(nextSigma({ ...base, realized: 300.4 })).toBe(300);
  });

  it('caps the move at one step either way', () => {
    expect(nextSigma({ ...base, realized: 900 })).toBe(331 + 67);
    expect(nextSigma({ ...base, realized: 210 })).toBe(331 - 67);
  });

  it('never goes below the floor', () => {
    expect(nextSigma({ ...base, current: 220, realized: 50 })).toBe(200);
  });

  it('is null when nothing changes or the floor is out of reach in one step', () => {
    expect(nextSigma({ ...base, realized: 331 })).toBeNull();
    expect(nextSigma({ ...base, current: 200, realized: 10 })).toBeNull();
    expect(nextSigma({ current: 100, floor: 200, maxStepBps: 2000, realized: 300 })).toBeNull();
  });
});
