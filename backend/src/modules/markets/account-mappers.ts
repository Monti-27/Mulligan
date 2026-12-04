import type { Address } from '@solana/kit';
import {
  type Market,
  type Pool,
  type Position,
  PositionStatus,
  RejectReason,
  Side,
  type MulliganWindow,
  type UserSummary,
} from '@mulligan/schemas';
import { liquidationPriceE8 } from '@mulligan/sdk';
import type { ChainConfig } from '../../contracts/index.js';
import type {
  DecodedConfig,
  DecodedMarket,
  DecodedPool,
  DecodedPosition,
  DecodedUserAccount,
} from '../../infra/solana/program-types.js';

/** u8 value of mulligan_window_index meaning "no mulligan" (SPEC 3.2). */
const NO_MULLIGAN = 255;
const BPS = 10_000n;
/** Statuses where the position is live and can be liquidated. */
const LIVE_STATUSES: ReadonlySet<PositionStatus> = new Set([
  'open',
  'pending_close',
  'pending_mulligan',
]);

const optionalTime = (t: bigint): number | null => (t > 0n ? Number(t) : null);
const optionalAmount = (v: bigint): string | null =>
  v > 0n ? v.toString() : null;

export function decodeSymbol(
  market: Pick<DecodedMarket, 'symbol' | 'symbolLen'>,
): string {
  return new TextDecoder().decode(
    Uint8Array.from(Array.from(market.symbol).slice(0, market.symbolLen)),
  );
}

export function feedIdHex(feedId: ArrayLike<number>): string {
  return `0x${Array.from(feedId, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function mapConfig(c: DecodedConfig): ChainConfig {
  return {
    admin: c.admin,
    executor: c.executor,
    rentPayer: c.rentPayer,
    usdcMint: c.usdcMint,
    openFeeBps: c.openFeeBps,
    closeFeeBps: c.closeFeeBps,
    protocolShareBps: c.protocolShareBps,
    mulliganMarkupBps: c.mulliganMarkupBps,
    maxPriceAgeS: c.maxPriceAgeS,
    maxFillDelayS: c.maxFillDelayS,
    cancelAfterS: c.cancelAfterS,
    maxConfBps: c.maxConfBps,
    faucetAmount: c.faucetAmount.toString(),
    faucetCooldownS: c.faucetCooldownS,
    paused: c.paused,
  };
}

/** Configured mulligan windows; unused slots (seconds 0) are dropped, indexes are kept. */
export function mapMulliganWindows(
  m: Pick<DecodedMarket, 'mulliganWindows'>,
): MulliganWindow[] {
  return Array.from(m.mulliganWindows)
    .map((w, index) => ({ index, seconds: w.seconds, enabled: w.enabled }))
    .filter((w) => w.seconds > 0);
}

export function mapMarket(
  address: Address,
  m: DecodedMarket,
  markPriceE8: bigint | null,
): Market {
  return {
    address,
    symbol: decodeSymbol(m),
    feedId: feedIdHex(m.feedId),
    sigmaDailyBps: m.sigmaDailyBps,
    sigmaUpdatedAt: Number(m.sigmaUpdatedAt),
    longOi: m.longOi.toString(),
    shortOi: m.shortOi.toString(),
    maxOiBps: m.maxOiBps,
    maxPositionUsd: m.maxPositionUsd.toString(),
    minCollateral: m.minCollateral.toString(),
    minLeverageX10: m.minLeverageX10,
    maxLeverageX10: m.maxLeverageX10,
    maintenanceBps: m.maintenanceBps,
    maxProfitBps: m.maxProfitBps,
    mulliganWindows: mapMulliganWindows(m),
    markPriceE8: markPriceE8 === null ? null : markPriceE8.toString(),
  };
}

export function mapPool(
  address: Address,
  p: DecodedPool,
  lpSupply: bigint,
): Pool {
  const utilization =
    p.totalAssets > 0n ? (p.reserved * BPS) / p.totalAssets : 0n;
  return {
    address,
    totalAssets: p.totalAssets.toString(),
    reserved: p.reserved.toString(),
    escrow: p.escrow.toString(),
    collateralLocked: p.collateralLocked.toString(),
    protocolFees: p.protocolFees.toString(),
    feesEarned: p.feesEarned.toString(),
    premiumsEarned: p.premiumsEarned.toString(),
    refundsPaid: p.refundsPaid.toString(),
    lpSupply: lpSupply.toString(),
    maxUtilizationBps: p.maxUtilizationBps,
    utilizationBps: Number(utilization),
  };
}

/** What a position needs from its market and the config to be rendered. */
export interface PositionContext {
  symbol: string;
  mulliganWindows: ArrayLike<{ seconds: number }>;
  maintenanceBps: number;
  closeFeeBps: number;
}

export function positionContext(
  market: DecodedMarket,
  config: Pick<DecodedConfig, 'closeFeeBps'>,
): PositionContext {
  return {
    symbol: decodeSymbol(market),
    mulliganWindows: market.mulliganWindows,
    maintenanceBps: market.maintenanceBps,
    closeFeeBps: config.closeFeeBps,
  };
}

/**
 * Leverage is not stored on chain. size = floor(collateral * lev / 10), so
 * ceil(size * 10 / collateral) recovers lev exactly whenever collateral > 10 base units.
 */
export function leverageFromSize(collateral: bigint, sizeUsd: bigint): number {
  if (collateral <= 0n) return 1;
  const lev = (sizeUsd * 10n + collateral - 1n) / collateral;
  return lev > 0n ? Number(lev) : 1;
}

export function mapPosition(
  address: Address,
  p: DecodedPosition,
  ctx: PositionContext,
): Position {
  const side = Side.options[p.side];
  const status = PositionStatus.options[p.status];
  if (side === undefined || status === undefined) {
    throw new Error(
      `Position ${address} has an unknown side ${p.side} or status ${p.status}`,
    );
  }
  const hasMulligan = p.mulliganWindowIndex !== NO_MULLIGAN;
  const windowSeconds = hasMulligan
    ? ctx.mulliganWindows[p.mulliganWindowIndex]?.seconds
    : undefined;
  const liquidation =
    LIVE_STATUSES.has(status) && p.entryPrice > 0n
      ? liquidationPriceE8({
          side,
          collateral: p.collateral,
          size: p.sizeUsd,
          entryE8: p.entryPrice,
          closeFeeBps: ctx.closeFeeBps,
          maintenanceBps: ctx.maintenanceBps,
        })
      : null;
  return {
    address,
    owner: p.owner,
    market: p.market,
    symbol: ctx.symbol,
    nonce: p.nonce.toString(),
    side,
    status,
    collateral: p.collateral.toString(),
    sizeUsd: p.sizeUsd.toString(),
    leverageX10: leverageFromSize(p.collateral, p.sizeUsd),
    entryPriceE8: optionalAmount(p.entryPrice),
    openedAt: optionalTime(p.openedAt),
    mulliganWindowSeconds:
      windowSeconds && windowSeconds > 0 ? windowSeconds : null,
    mulliganUntil: hasMulligan ? optionalTime(p.mulliganUntil) : null,
    mulliganPremium: p.mulliganPremium.toString(),
    mulliganCap: p.mulliganCap.toString(),
    requestedAt: optionalTime(p.requestedAt),
    acceptablePriceE8: optionalAmount(p.acceptablePrice),
    exitPriceE8: optionalAmount(p.exitPrice),
    pnl: p.pnl.toString(),
    refund: p.refund.toString(),
    feesPaid: p.feesPaid.toString(),
    closedAt: optionalTime(p.closedAt),
    rejectReason:
      p.rejectReason > 0
        ? (RejectReason.options[p.rejectReason - 1] ?? null)
        : null,
    liquidationPriceE8:
      liquidation !== null && liquidation > 0n ? liquidation.toString() : null,
  };
}

export function mapUser(
  wallet: Address,
  user: DecodedUserAccount | null,
  balances: { usdc: bigint; lp: bigint },
  faucetCooldownS: number,
): UserSummary {
  const lastFaucetAt = user ? optionalTime(user.lastFaucetAt) : null;
  return {
    wallet,
    nextNonce: (user?.nextNonce ?? 0n).toString(),
    usdcBalance: balances.usdc.toString(),
    lpBalance: balances.lp.toString(),
    lastFaucetAt,
    canFaucetAt: lastFaucetAt === null ? 0 : lastFaucetAt + faucetCooldownS,
    trades: user?.trades ?? 0,
    mulligans: user?.mulligans ?? 0,
    totalRefunded: (user?.totalRefunded ?? 0n).toString(),
  };
}
