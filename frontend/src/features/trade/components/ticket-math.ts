/** Pure helpers for ticket controls. Display and UX only; the quote is the source of truth. */

const NICE_LEVERAGE_X = [1, 2, 3, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500, 1000];

/** Slider marks: min, up to three "nice" values near the quartiles, max. All leverageX10. */
export function leverageMarks(minX10: number, maxX10: number): number[] {
  const inside = NICE_LEVERAGE_X.map((x) => x * 10).filter((v) => v > minX10 && v < maxX10);
  const picked = new Set<number>();
  for (const q of [0.25, 0.5, 0.75]) {
    const target = minX10 + (maxX10 - minX10) * q;
    const best = inside.reduce<number | null>((acc, v) => (acc === null || Math.abs(v - target) < Math.abs(acc - target) ? v : acc), null);
    if (best !== null) picked.add(best);
  }
  return [minX10, ...[...picked].sort((a, b) => a - b), maxX10];
}

/** Middle mark: the ticket's starting leverage. */
export function defaultLeverage(minX10: number, maxX10: number): number {
  const marks = leverageMarks(minX10, maxX10);
  return marks[Math.floor(marks.length / 2)] ?? minX10;
}

const CENT = 10_000n;

/**
 * Largest collateral whose total cost (collateral + open fee + mulligan premium) fits the balance.
 * premium and size come from the current quote so the premium rate matches the selected window.
 */
export function maxCollateral(args: { balance: bigint; leverageX10: number; openFeeBps: number; quoteSize: bigint | null; quotePremium: bigint | null }): bigint {
  const { balance, leverageX10, openFeeBps, quoteSize, quotePremium } = args;
  const SCALE = 100_000_000n;
  const premiumPerSize = quoteSize && quoteSize > 0n && quotePremium ? (quotePremium * SCALE) / quoteSize : 0n;
  const feePerSize = (BigInt(openFeeBps) * SCALE) / 10_000n;
  const lev = BigInt(leverageX10);
  const raw = (balance * 10n * SCALE) / (10n * SCALE + lev * (feePerSize + premiumPerSize));
  const floored = (raw / CENT) * CENT - CENT;
  return floored > 0n ? floored : 0n;
}

/** Base units to an input string with up to 2 decimals, no grouping. */
export function toInputString(units: bigint): string {
  const cents = units / CENT;
  const whole = cents / 100n;
  const frac = cents % 100n;
  return frac === 0n ? String(whole) : `${whole}.${String(frac).padStart(2, "0")}`;
}

/** Max-slippage presets offered in the ticket (user preference, in bps). */
export const SLIPPAGE_PRESETS_BPS = [10, 50, 100] as const;
export const DEFAULT_SLIPPAGE_BPS = 50;
