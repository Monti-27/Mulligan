/** Owner: A5. Display formatting. Money stays bigint until this layer. */

const USDC_DECIMALS = 6;
const PRICE_DECIMALS = 8;

function toNumber(units: bigint | string, decimals: number): number {
  return Number(BigInt(units)) / 10 ** decimals;
}

export function usdFromBase(units: bigint | string): number {
  return toNumber(units, USDC_DECIMALS);
}

export function priceFromE8(e8: bigint | string): number {
  return toNumber(e8, PRICE_DECIMALS);
}

export function formatUsd(units: bigint | string, opts: { signed?: boolean; compact?: boolean; decimals?: number } = {}): string {
  const value = usdFromBase(units);
  const fmt = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: opts.compact ? "compact" : "standard",
    minimumFractionDigits: opts.compact ? 0 : (opts.decimals ?? 2),
    maximumFractionDigits: opts.compact ? 2 : (opts.decimals ?? 2),
    signDisplay: opts.signed ? "exceptZero" : "auto",
  });
  return fmt.format(value);
}

export function formatPrice(e8: bigint | string, decimals = BigInt(e8) > 0n && BigInt(e8) < 100_000_000n ? 5 : 2): string {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(priceFromE8(e8));
}

export function formatBps(bps: number, opts: { signed?: boolean } = {}): string {
  const pct = bps / 100;
  const sign = opts.signed && pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatLeverage(leverageX10: number): string {
  return `${(leverageX10 / 10).toFixed(leverageX10 % 10 === 0 ? 0 : 1)}x`;
}

export function shortAddress(address: string, size = 4): string {
  return `${address.slice(0, size)}…${address.slice(-size)}`;
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}:${String(r).padStart(2, "0")}`;
}

/** Parses a user-typed dollar amount into USDC base units; returns null if invalid. */
export function parseUsdInput(input: string): bigint | null {
  const clean = input.replace(/[$,\s]/g, "");
  if (!/^\d*(\.\d{0,6})?$/.test(clean) || clean === "" || clean === ".") return null;
  const [whole = "0", frac = ""] = clean.split(".");
  return BigInt(whole || "0") * 10n ** BigInt(USDC_DECIMALS) + BigInt((frac + "000000").slice(0, USDC_DECIMALS));
}
