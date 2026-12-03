/**
 * Integer helpers for the SPEC 3.4 mirror. Every value is a bigint so u64/i128 math never
 * loses precision. Inputs accept `number` too because Codama decodes u8/u16/u32 as numbers.
 */
export type IntLike = bigint | number;

export const BPS = 10_000n;

/** The only math constant in code (SPEC 2): 1/sqrt(2*pi) scaled by 1e7. */
export const ATM_FACTOR_1E7 = 3_989_423n;

/** Converts to bigint, rejecting non-integers instead of rounding them silently. */
export function toBig(value: IntLike): bigint {
  if (typeof value === "bigint") return value;
  if (!Number.isSafeInteger(value)) throw new RangeError(`expected a safe integer, got ${value}`);
  return BigInt(value);
}

function assertPositiveDivisor(b: bigint): void {
  if (b <= 0n) throw new RangeError("divisor must be positive");
}

/** SPEC `ceil_div(a, b) = (a + b - 1) / b` for a >= 0, b > 0. */
export function ceilDiv(a: bigint, b: bigint): bigint {
  assertPositiveDivisor(b);
  if (a < 0n) throw new RangeError("ceilDiv expects a non-negative dividend");
  return (a + b - 1n) / b;
}

/** Division rounding toward negative infinity (Rust `i128::div_euclid` for b > 0). */
export function floorDiv(a: bigint, b: bigint): bigint {
  assertPositiveDivisor(b);
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
}

/** Division rounding toward positive infinity for any sign of a, b > 0. */
export function ceilDivSigned(a: bigint, b: bigint): bigint {
  return -floorDiv(-a, b);
}

/** floor(sqrt(n)) for n >= 0, exact. */
export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError("isqrt expects a non-negative value");
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

export const U64_MAX = (1n << 64n) - 1n;

export const minBig = (a: bigint, b: bigint): bigint => (a < b ? a : b);
export const maxBig = (a: bigint, b: bigint): bigint => (a > b ? a : b);
