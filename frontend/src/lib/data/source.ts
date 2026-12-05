import type {
  CandlesResponse,
  FeedEvent,
  LeaderboardEntry,
  MarketsResponse,
  Pool,
  Position,
  QuoteRequest,
  QuoteResponse,
  Side,
  StreamChannel,
  StreamEvent,
  UserSummary,
} from "@mulligan/schemas";

/**
 * Owner: A5 (coordinator wrote the first version). The single seam between hooks and data.
 * Paper mode and live mode both implement it, so components never know which one runs.
 */

export type Resolution = "1m" | "5m" | "15m" | "1h";

/** What the session hands to mutations so a data source can get a transaction signed. */
export interface TxSigner {
  wallet: string;
  kind: "embedded" | "external";
  /** Sign compiled message bytes (embedded Privy wallets). Returns raw 64-byte signature. */
  signMessage(message: Uint8Array): Promise<Uint8Array>;
  /** Sign a wire transaction (external wallets). Returns the signed wire bytes. */
  signTransaction(transaction: Uint8Array): Promise<Uint8Array>;
}

export interface TxResult {
  signature: string;
  position: string | null;
}

export interface OpenInput {
  symbol: string;
  side: Side;
  collateral: string;
  leverageX10: number;
  mulliganWindowIndex: number | null;
  /** Max price move tolerated vs the current mark, in bps. */
  slippageBps: number;
}

export interface CloseInput {
  position: string;
  slippageBps: number;
}

export interface PositionActionInput {
  position: string;
}

export interface DataSource {
  readonly mode: "paper" | "live";
  getMarkets(): Promise<MarketsResponse>;
  getPool(): Promise<Pool>;
  getUser(wallet: string): Promise<UserSummary>;
  getPositions(owner: string): Promise<Position[]>;
  getPosition(address: string): Promise<Position>;
  getHistory(symbol: string, resolution: Resolution): Promise<CandlesResponse>;
  getFeed(limit: number): Promise<FeedEvent[]>;
  getLeaderboard(): Promise<LeaderboardEntry[]>;
  quote(request: QuoteRequest): Promise<QuoteResponse>;
  open(input: OpenInput, signer: TxSigner): Promise<TxResult>;
  close(input: CloseInput, signer: TxSigner): Promise<TxResult>;
  mulligan(input: PositionActionInput, signer: TxSigner): Promise<TxResult>;
  cancel(input: PositionActionInput, signer: TxSigner): Promise<TxResult>;
  faucet(signer: TxSigner): Promise<TxResult>;
  lpDeposit(amount: string, signer: TxSigner): Promise<TxResult>;
  lpWithdraw(shares: string, signer: TxSigner): Promise<TxResult>;
  /** Live events for the given channels. Returns an unsubscribe function. */
  subscribe(channels: StreamChannel[], onEvent: (event: StreamEvent) => void): () => void;
}
