import { z } from "zod";
import {
  Candle,
  FeedEvent,
  LeaderboardEntry,
  Market,
  Pool,
  Position,
  PublicConfig,
  Side,
  UserSummary,
} from "./domain.js";
import {
  Address,
  Base64,
  BaseUnits,
  LeverageX10,
  MarketSymbol,
  PriceE8,
  TxSignature,
  UnixSeconds,
} from "./primitives.js";

// ---------- shared ----------

export const ApiError = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiError>;

/** Returned by every transaction-building route. The client signs, then calls /tx/submit. */
export const UnsignedTx = z.object({
  txId: z.string().uuid(),
  /** Compiled v0 message bytes (sign these with an embedded Privy wallet). */
  message: Base64,
  /** Full wire transaction with empty signature slots (sign this with an external wallet). */
  transaction: Base64,
  /** Position the transaction acts on, when there is one. */
  position: Address.nullable(),
  expiresAt: UnixSeconds,
});
export type UnsignedTx = z.infer<typeof UnsignedTx>;

const WalletBody = z.object({ wallet: Address });

// ---------- requests ----------

export const SymbolParams = z.object({ symbol: MarketSymbol });
export const AddressParams = z.object({ address: Address });
export const WalletParams = z.object({ wallet: Address });

export const PositionsQuery = z.object({ owner: Address });
export const FeedQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export const HistoryQuery = z.object({
  resolution: z.enum(["1m", "5m", "15m", "1h"]).default("1m"),
  from: z.coerce.number().int().nonnegative().optional(),
  to: z.coerce.number().int().nonnegative().optional(),
});
export const StreamQuery = z.object({
  /** Comma separated: price:SOL,positions:<owner>,feed,pool */
  channels: z.string().min(1).max(512),
});

export const QuoteRequest = z.object({
  symbol: MarketSymbol,
  side: Side,
  collateral: BaseUnits,
  leverageX10: LeverageX10,
  mulliganWindowIndex: z.number().int().min(0).max(3).nullable(),
});
export type QuoteRequest = z.infer<typeof QuoteRequest>;

export const OpenRequest = WalletBody.extend({
  symbol: MarketSymbol,
  side: Side,
  collateral: BaseUnits,
  leverageX10: LeverageX10,
  mulliganWindowIndex: z.number().int().min(0).max(3).nullable(),
  acceptablePriceE8: PriceE8,
});
export type OpenRequest = z.infer<typeof OpenRequest>;

export const CloseRequest = WalletBody.extend({ position: Address, acceptablePriceE8: PriceE8 });
export type CloseRequest = z.infer<typeof CloseRequest>;

export const PositionActionRequest = WalletBody.extend({ position: Address });
export type PositionActionRequest = z.infer<typeof PositionActionRequest>;

export const FaucetRequest = WalletBody;
export type FaucetRequest = z.infer<typeof FaucetRequest>;

export const LpDepositRequest = WalletBody.extend({ amount: BaseUnits });
export type LpDepositRequest = z.infer<typeof LpDepositRequest>;

export const LpWithdrawRequest = WalletBody.extend({ shares: BaseUnits });
export type LpWithdrawRequest = z.infer<typeof LpWithdrawRequest>;

export const TxSubmitRequest = z
  .object({
    txId: z.string().uuid(),
    /** base58 ed25519 signature over `UnsignedTx.message` (embedded wallets). */
    signature: z.string().min(64).max(90).optional(),
    /** base64 wire transaction signed by the wallet (external wallets). */
    signedTransaction: Base64.optional(),
  })
  .refine((v) => Boolean(v.signature) !== Boolean(v.signedTransaction), {
    message: "provide exactly one of signature or signedTransaction",
  });
export type TxSubmitRequest = z.infer<typeof TxSubmitRequest>;

// ---------- responses ----------

export const HealthResponse = z.object({
  status: z.enum(["ok", "degraded"]),
  checks: z.record(z.string(), z.object({ ok: z.boolean(), detail: z.string().optional() })),
  gasWalletLamports: z.string().regex(/^\d+$/).nullable(),
  executorLagSeconds: z.number().nonnegative().nullable(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const MarketsResponse = z.object({ config: PublicConfig, markets: z.array(Market) });
export type MarketsResponse = z.infer<typeof MarketsResponse>;

export const PositionsResponse = z.object({ positions: z.array(Position) });
export type PositionsResponse = z.infer<typeof PositionsResponse>;

export const QuoteResponse = z.object({
  sizeUsd: BaseUnits,
  openFee: BaseUnits,
  closeFeeEstimate: BaseUnits,
  mulliganPremium: BaseUnits,
  mulliganCap: BaseUnits,
  mulliganWindowSeconds: z.number().int().positive().nullable(),
  entryPriceEstimateE8: PriceE8,
  liquidationPriceE8: PriceE8,
  /** collateral + openFee + mulliganPremium */
  totalCost: BaseUnits,
  sigmaDailyBps: z.number().int().nonnegative(),
});
export type QuoteResponse = z.infer<typeof QuoteResponse>;

export const TxSubmitResponse = z.object({
  signature: TxSignature,
  status: z.literal("submitted"),
});
export type TxSubmitResponse = z.infer<typeof TxSubmitResponse>;

export const CandlesResponse = z.object({ symbol: MarketSymbol, candles: z.array(Candle) });
export type CandlesResponse = z.infer<typeof CandlesResponse>;

export const FeedResponse = z.object({ events: z.array(FeedEvent) });
export type FeedResponse = z.infer<typeof FeedResponse>;

export const LeaderboardResponse = z.object({ entries: z.array(LeaderboardEntry) });
export type LeaderboardResponse = z.infer<typeof LeaderboardResponse>;

export const UserResponse = UserSummary;
export type UserResponse = z.infer<typeof UserResponse>;

export const PoolResponse = Pool;
export const MarketResponse = Market;
export const PositionResponse = Position;

// ---------- route table ----------

type RouteDef = {
  method: "GET" | "POST";
  path: string;
  auth: boolean;
  owner: "A2" | "A3";
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  response: z.ZodType;
};

/** The exact HTTP surface. Backend controllers and the frontend api-client both use it. */
export const ApiRoutes = {
  health: { method: "GET", path: "/health", auth: false, owner: "A2", response: HealthResponse },
  markets: { method: "GET", path: "/markets", auth: false, owner: "A2", response: MarketsResponse },
  market: { method: "GET", path: "/markets/:symbol", auth: false, owner: "A2", params: SymbolParams, response: MarketResponse },
  pool: { method: "GET", path: "/pool", auth: false, owner: "A2", response: PoolResponse },
  user: { method: "GET", path: "/users/:wallet", auth: false, owner: "A2", params: WalletParams, response: UserResponse },
  positions: { method: "GET", path: "/positions", auth: false, owner: "A2", query: PositionsQuery, response: PositionsResponse },
  position: { method: "GET", path: "/positions/:address", auth: false, owner: "A2", params: AddressParams, response: PositionResponse },
  quote: { method: "POST", path: "/trade/quote", auth: false, owner: "A2", body: QuoteRequest, response: QuoteResponse },
  open: { method: "POST", path: "/trade/open", auth: true, owner: "A2", body: OpenRequest, response: UnsignedTx },
  close: { method: "POST", path: "/trade/close", auth: true, owner: "A2", body: CloseRequest, response: UnsignedTx },
  mulligan: { method: "POST", path: "/trade/mulligan", auth: true, owner: "A2", body: PositionActionRequest, response: UnsignedTx },
  cancel: { method: "POST", path: "/trade/cancel", auth: true, owner: "A2", body: PositionActionRequest, response: UnsignedTx },
  faucet: { method: "POST", path: "/faucet", auth: true, owner: "A2", body: FaucetRequest, response: UnsignedTx },
  lpDeposit: { method: "POST", path: "/pool/deposit", auth: true, owner: "A2", body: LpDepositRequest, response: UnsignedTx },
  lpWithdraw: { method: "POST", path: "/pool/withdraw", auth: true, owner: "A2", body: LpWithdrawRequest, response: UnsignedTx },
  txSubmit: { method: "POST", path: "/tx/submit", auth: true, owner: "A2", body: TxSubmitRequest, response: TxSubmitResponse },
  priceHistory: { method: "GET", path: "/price/:symbol/history", auth: false, owner: "A3", params: SymbolParams, query: HistoryQuery, response: CandlesResponse },
  feed: { method: "GET", path: "/feed", auth: false, owner: "A3", query: FeedQuery, response: FeedResponse },
  leaderboard: { method: "GET", path: "/leaderboard", auth: false, owner: "A3", response: LeaderboardResponse },
} as const satisfies Record<string, RouteDef>;

export type ApiRouteName = keyof typeof ApiRoutes;
export type ApiResponse<N extends ApiRouteName> = z.infer<(typeof ApiRoutes)[N]["response"]>;

/** Stream route (SSE) is not JSON, so it sits outside ApiRoutes. Owner: A3. */
export const STREAM_PATH = "/stream";
/** Helius webhook receiver. Owner: A3. Header name carries the shared secret. */
export const HELIUS_WEBHOOK_PATH = "/webhooks/helius";
export const HELIUS_WEBHOOK_AUTH_HEADER = "authorization";
