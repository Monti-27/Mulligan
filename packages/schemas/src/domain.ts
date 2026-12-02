import { z } from "zod";
import {
  Address,
  BaseUnits,
  Bps,
  LeverageX10,
  MarketSymbol,
  PriceE8,
  SignedBaseUnits,
  TxSignature,
  UnixSeconds,
} from "./primitives.js";

export const Side = z.enum(["long", "short"]);
export type Side = z.infer<typeof Side>;

/** Mirrors the on-chain PositionStatus enum (same order). */
export const PositionStatus = z.enum([
  "pending_open",
  "open",
  "pending_close",
  "pending_mulligan",
  "closed",
  "mulliganed",
  "liquidated",
  "rejected",
  "cancelled",
]);
export type PositionStatus = z.infer<typeof PositionStatus>;

export const RejectReason = z.enum(["slippage", "size", "oi_cap", "utilization"]);
export type RejectReason = z.infer<typeof RejectReason>;

export const MulliganWindow = z.object({
  index: z.number().int().min(0).max(3),
  seconds: z.number().int().positive(),
  enabled: z.boolean(),
});
export type MulliganWindow = z.infer<typeof MulliganWindow>;

/** Public subset of the on-chain Config account. */
export const PublicConfig = z.object({
  openFeeBps: Bps,
  closeFeeBps: Bps,
  protocolShareBps: Bps,
  mulliganMarkupBps: Bps,
  maxPriceAgeS: z.number().int().nonnegative(),
  maxFillDelayS: z.number().int().nonnegative(),
  cancelAfterS: z.number().int().nonnegative(),
  maxConfBps: Bps,
  faucetAmount: BaseUnits,
  faucetCooldownS: z.number().int().nonnegative(),
  paused: z.boolean(),
});
export type PublicConfig = z.infer<typeof PublicConfig>;

export const Market = z.object({
  address: Address,
  symbol: MarketSymbol,
  feedId: z.string().regex(/^0x[0-9a-f]{64}$/),
  sigmaDailyBps: z.number().int().nonnegative(),
  sigmaUpdatedAt: UnixSeconds,
  longOi: BaseUnits,
  shortOi: BaseUnits,
  maxOiBps: Bps,
  maxPositionUsd: BaseUnits,
  minCollateral: BaseUnits,
  minLeverageX10: LeverageX10,
  maxLeverageX10: LeverageX10,
  maintenanceBps: Bps,
  maxProfitBps: Bps,
  mulliganWindows: z.array(MulliganWindow).max(4),
  /** Latest oracle price, if the backend has one. */
  markPriceE8: PriceE8.nullable(),
});
export type Market = z.infer<typeof Market>;

export const Pool = z.object({
  address: Address,
  totalAssets: BaseUnits,
  reserved: BaseUnits,
  escrow: BaseUnits,
  collateralLocked: BaseUnits,
  protocolFees: BaseUnits,
  feesEarned: BaseUnits,
  premiumsEarned: BaseUnits,
  refundsPaid: BaseUnits,
  lpSupply: BaseUnits,
  maxUtilizationBps: Bps,
  utilizationBps: Bps,
});
export type Pool = z.infer<typeof Pool>;

export const Position = z.object({
  address: Address,
  owner: Address,
  market: Address,
  symbol: MarketSymbol,
  nonce: z.string().regex(/^\d+$/),
  side: Side,
  status: PositionStatus,
  collateral: BaseUnits,
  sizeUsd: BaseUnits,
  leverageX10: LeverageX10,
  entryPriceE8: PriceE8.nullable(),
  openedAt: UnixSeconds.nullable(),
  mulliganWindowSeconds: z.number().int().positive().nullable(),
  mulliganUntil: UnixSeconds.nullable(),
  mulliganPremium: BaseUnits,
  mulliganCap: BaseUnits,
  requestedAt: UnixSeconds.nullable(),
  acceptablePriceE8: PriceE8.nullable(),
  exitPriceE8: PriceE8.nullable(),
  pnl: SignedBaseUnits,
  refund: BaseUnits,
  feesPaid: BaseUnits,
  closedAt: UnixSeconds.nullable(),
  rejectReason: RejectReason.nullable(),
  /** Display estimate computed by the backend with @mulligan/sdk. */
  liquidationPriceE8: PriceE8.nullable(),
});
export type Position = z.infer<typeof Position>;

export const FeedEventKind = z.enum(["opened", "closed", "mulliganed", "liquidated"]);
export type FeedEventKind = z.infer<typeof FeedEventKind>;

export const FeedEvent = z.object({
  id: z.string().min(1),
  kind: FeedEventKind,
  owner: Address,
  position: Address,
  symbol: MarketSymbol,
  side: Side,
  /** opened: size; closed: pnl; mulliganed: refund; liquidated: pnl. */
  amount: SignedBaseUnits,
  txSignature: TxSignature.nullable(),
  createdAt: UnixSeconds,
});
export type FeedEvent = z.infer<typeof FeedEvent>;

export const Candle = z.object({
  time: UnixSeconds,
  open: z.number().positive(),
  high: z.number().positive(),
  low: z.number().positive(),
  close: z.number().positive(),
  /** Base-asset volume, when the source reports it. */
  volume: z.number().nonnegative().optional(),
});
export type Candle = z.infer<typeof Candle>;

export const LeaderboardEntry = z.object({
  owner: Address,
  totalRefunded: BaseUnits,
  mulligans: z.number().int().nonnegative(),
  trades: z.number().int().nonnegative(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntry>;

export const UserSummary = z.object({
  wallet: Address,
  nextNonce: z.string().regex(/^\d+$/),
  usdcBalance: BaseUnits,
  lpBalance: BaseUnits,
  lastFaucetAt: UnixSeconds.nullable(),
  canFaucetAt: UnixSeconds,
  trades: z.number().int().nonnegative(),
  mulligans: z.number().int().nonnegative(),
  totalRefunded: BaseUnits,
});
export type UserSummary = z.infer<typeof UserSummary>;
