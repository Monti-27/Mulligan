import type { Market, PublicConfig, QuoteResponse, Side } from "@mulligan/schemas";
import {
  ATM_FACTOR_1E7,
  BPS,
  ceilDiv,
  ceilDivSigned,
  floorDiv,
  isqrt,
  maxBig,
  minBig,
  toBig,
  U64_MAX,
  type IntLike,
} from "./int.js";

/** Exact bigint mirror of SPEC 3.4 (trade math). Same rounding as the program, bit for bit. */

const SECONDS_PER_DAY = 86_400n;
const PREMIUM_T1_DIVISOR = 10n ** 11n;
const PREMIUM_MARKUP_DIVISOR = 10n ** 10n;
const PRICE_DECIMALS = 8;

/** size_usd = collateral * leverage_x10 / 10 (floor). */
export function sizeUsd(collateral: IntLike, leverageX10: IntLike): bigint {
  return (toBig(collateral) * toBig(leverageX10)) / 10n;
}

/** fee(size, bps) = ceil_div(size * bps, 10_000). */
export function feeFor(size: IntLike, bps: IntLike): bigint {
  return ceilDiv(toBig(size) * toBig(bps), BPS);
}

/** floor(sqrt(seconds / 86_400) * 1e6), computed exactly as isqrt(floor(seconds * 1e12 / 86_400)). */
export function sqrtDayFraction1e6(seconds: number): bigint {
  const s = toBig(seconds);
  if (s < 0n) throw new RangeError("seconds must be non-negative");
  return isqrt((s * 10n ** 12n) / SECONDS_PER_DAY);
}

export interface PremiumInput {
  size: IntLike;
  sigmaDailyBps: IntLike;
  sqrtDayFraction1e6: IntLike;
  mulliganMarkupBps: IntLike;
}

/** t1 = size * 3_989_423 * sigma * sqrt_frac; t2 = ceil_div(t1, 1e11); ceil_div(t2 * markup, 1e10). */
export function mulliganPremium(input: PremiumInput): bigint {
  const t1 = toBig(input.size) * ATM_FACTOR_1E7 * toBig(input.sigmaDailyBps) * toBig(input.sqrtDayFraction1e6);
  const t2 = ceilDiv(t1, PREMIUM_T1_DIVISOR);
  return ceilDiv(t2 * toBig(input.mulliganMarkupBps), PREMIUM_MARKUP_DIVISOR);
}

/** Premium at the highest sigma one keeper step can reach: sigma + ceil_div(sigma * step, 10_000). */
export function maxMulliganPremium(input: PremiumInput & { sigmaMaxStepBps: IntLike }): bigint {
  const sigma = toBig(input.sigmaDailyBps);
  const stepped = sigma + ceilDiv(sigma * toBig(input.sigmaMaxStepBps), BPS);
  return mulliganPremium({ ...input, sigmaDailyBps: stepped });
}

/** size_usd * max_profit_bps / 10_000 (floor): the most a position can win. */
export function maxProfitFor(size: IntLike, maxProfitBps: IntLike): bigint {
  return (toBig(size) * toBig(maxProfitBps)) / BPS;
}

/** Signed pnl rounded toward -inf, optionally capped at + size * maxProfitBps / 10_000. */
export function pnlFor(side: Side, size: IntLike, entryE8: IntLike, exitE8: IntLike, maxProfitBps?: IntLike): bigint {
  const entry = toBig(entryE8);
  const exit = toBig(exitE8);
  const diff = side === "long" ? exit - entry : entry - exit;
  const pnl = floorDiv(toBig(size) * diff, entry);
  return maxProfitBps === undefined ? pnl : minBig(pnl, maxProfitFor(size, maxProfitBps));
}

/** reserve = size_usd * max_profit_bps / 10_000 + (mulligan ? mulligan_cap : 0). Pass mulliganCap 0 for no mulligan. */
export function reserveFor(input: { size: IntLike; maxProfitBps: IntLike; mulliganCap: IntLike }): bigint {
  return maxProfitFor(input.size, input.maxProfitBps) + toBig(input.mulliganCap);
}

/** close payout = max(0, collateral + pnl - close_fee). */
export function closePayout(input: { collateral: IntLike; pnl: IntLike; closeFee: IntLike }): bigint {
  return maxBig(0n, toBig(input.collateral) + toBig(input.pnl) - toBig(input.closeFee));
}

/** Mulligan refunds the loss up to mulligan_cap; a winning trade settles like a normal close. */
export function mulliganPayout(input: { collateral: IntLike; pnl: IntLike; mulliganCap: IntLike; closeFee: IntLike }): {
  refund: bigint;
  payout: bigint;
} {
  const pnl = toBig(input.pnl);
  if (pnl >= 0n) return { refund: 0n, payout: closePayout(input) };
  const refund = minBig(-pnl, toBig(input.mulliganCap));
  const payout = maxBig(0n, toBig(input.collateral) + pnl + refund - toBig(input.closeFee));
  return { refund, payout };
}

export interface LiquidationInput {
  side: Side;
  collateral: IntLike;
  size: IntLike;
  entryE8: IntLike;
  closeFeeBps: IntLike;
  maintenanceBps: IntLike;
}

/** collateral + pnl - close_fee <= ceil_div(size_usd * maintenance_bps, 10_000). */
export function isLiquidatable(input: Omit<LiquidationInput, "side" | "entryE8"> & { pnl: IntLike }): boolean {
  const size = toBig(input.size);
  const closeFee = feeFor(size, input.closeFeeBps);
  const maintenance = ceilDiv(size * toBig(input.maintenanceBps), BPS);
  return toBig(input.collateral) + toBig(input.pnl) - closeFee <= maintenance;
}

/**
 * Exact liquidation boundary. Long: the highest exit price at which the position is liquidatable
 * (0 if none). Short: the lowest such exit price. Derived from the floor in pnlFor, so
 * isLiquidatable holds at this price and not one e8 unit on the safe side of it.
 */
export function liquidationPriceE8(input: LiquidationInput): bigint {
  const size = toBig(input.size);
  const entry = toBig(input.entryE8);
  if (size <= 0n || entry <= 0n) throw new RangeError("size and entry must be positive");
  const closeFee = feeFor(size, input.closeFeeBps);
  const maintenance = ceilDiv(size * toBig(input.maintenanceBps), BPS);
  const buffer = toBig(input.collateral) - closeFee - maintenance;
  // pnl <= -buffer  <=>  size * move < (1 - buffer) * entry, with move the signed favourable move.
  const maxMove = ceilDivSigned((1n - buffer) * entry, size) - 1n;
  return input.side === "long" ? maxBig(0n, entry + maxMove) : entry - maxMove;
}

/** Pyth (price, exponent) to 8 decimals, floor. Throws when the result is not a positive u64. */
export function normalizePriceE8(price: bigint, exponent: number): bigint {
  if (!Number.isInteger(exponent)) throw new RangeError("exponent must be an integer");
  if (price <= 0n) throw new RangeError("InvalidPrice: price must be positive");
  const shift = exponent + PRICE_DECIMALS;
  const e8 = shift >= 0 ? price * 10n ** BigInt(shift) : price / 10n ** BigInt(-shift);
  if (e8 <= 0n) throw new RangeError("InvalidPrice: normalized price must be positive");
  if (e8 > U64_MAX) throw new RangeError("MathOverflow: normalized price exceeds u64");
  return e8;
}

// ---------- quote ----------

/** Program error names (SPEC 3.5) a quote can fail with before anything reaches the chain. */
export type QuoteErrorCode =
  | "Paused"
  | "LeverageOutOfRange"
  | "CollateralTooSmall"
  | "PositionTooLarge"
  | "MulliganWindowDisabled"
  | "InvalidPrice";

export class QuoteInputError extends Error {
  constructor(
    readonly code: QuoteErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "QuoteInputError";
  }
}

export interface QuoteInput {
  market: Market;
  config: PublicConfig;
  side: Side;
  collateral: IntLike;
  leverageX10: number;
  mulliganWindowIndex: number | null;
  /** Current mark, used as the entry estimate. */
  markE8: IntLike;
}

const USDC_DECIMALS = 6n;

/** "$1,234.50" from USDC base units (cents rounded up, so a minimum is never understated). */
function usdText(units: bigint): string {
  const cents = ceilDiv(units, 10n ** (USDC_DECIMALS - 2n));
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${whole}.${(cents % 100n).toString().padStart(2, "0")}`;
}

const leverageText = (x10: number): string => `${x10 % 10 === 0 ? x10 / 10 : (x10 / 10).toFixed(1)}x`;

function validateQuote(input: QuoteInput, collateral: bigint, size: bigint, markE8: bigint): void {
  const { market, config, leverageX10 } = input;
  if (config.paused) throw new QuoteInputError("Paused", "Trading is paused right now");
  if (leverageX10 < market.minLeverageX10 || leverageX10 > market.maxLeverageX10) {
    const range = `${leverageText(market.minLeverageX10)} to ${leverageText(market.maxLeverageX10)}`;
    throw new QuoteInputError("LeverageOutOfRange", `Leverage must be ${range}`);
  }
  if (collateral < BigInt(market.minCollateral)) {
    throw new QuoteInputError("CollateralTooSmall", `Minimum collateral is ${usdText(BigInt(market.minCollateral))}`);
  }
  if (size > BigInt(market.maxPositionUsd)) {
    throw new QuoteInputError("PositionTooLarge", `Maximum position size is ${usdText(BigInt(market.maxPositionUsd))}`);
  }
  if (markE8 <= 0n) throw new QuoteInputError("InvalidPrice", "No price yet, try again in a moment");
}

/** Server and client quote for a trade ticket, from public market + config data. */
export function quote(input: QuoteInput): QuoteResponse {
  const collateral = toBig(input.collateral);
  const markE8 = toBig(input.markE8);
  const size = sizeUsd(collateral, input.leverageX10);
  validateQuote(input, collateral, size, markE8);

  const window =
    input.mulliganWindowIndex === null ? null : input.market.mulliganWindows.find((w) => w.index === input.mulliganWindowIndex);
  if (window === undefined || (window !== null && !window.enabled)) {
    throw new QuoteInputError("MulliganWindowDisabled", "That mulligan window is not available right now");
  }

  const openFee = feeFor(size, input.config.openFeeBps);
  const premium = window
    ? mulliganPremium({
        size,
        sigmaDailyBps: input.market.sigmaDailyBps,
        sqrtDayFraction1e6: sqrtDayFraction1e6(window.seconds),
        mulliganMarkupBps: input.config.mulliganMarkupBps,
      })
    : 0n;
  const liquidation = liquidationPriceE8({
    side: input.side,
    collateral,
    size,
    entryE8: markE8,
    closeFeeBps: input.config.closeFeeBps,
    maintenanceBps: input.market.maintenanceBps,
  });

  return {
    sizeUsd: size.toString(),
    openFee: openFee.toString(),
    closeFeeEstimate: feeFor(size, input.config.closeFeeBps).toString(),
    mulliganPremium: premium.toString(),
    mulliganCap: window ? collateral.toString() : "0",
    mulliganWindowSeconds: window ? window.seconds : null,
    entryPriceEstimateE8: markE8.toString(),
    liquidationPriceE8: liquidation.toString(),
    totalCost: (collateral + openFee + premium).toString(),
    sigmaDailyBps: input.market.sigmaDailyBps,
  };
}
