import type {
  Market,
  Pool,
  Position,
  PositionStatus,
  PublicConfig,
  UserSummary,
} from '@mulligan/schemas';

export type ChainConfig = PublicConfig & {
  admin: string;
  executor: string;
  rentPayer: string;
  usdcMint: string;
};

/**
 * Decoded on-chain state as API-shaped objects. Implemented by A2 (markets module) with the
 * Codama decoders; exported under CHAIN_READER for A3 (executor, keeper, indexer).
 */
export interface ChainReader {
  getConfig(): Promise<ChainConfig>;
  listMarkets(): Promise<Market[]>;
  getMarket(symbol: string): Promise<Market | null>;
  getPool(): Promise<Pool>;
  getPosition(address: string): Promise<Position | null>;
  listPositionsByOwner(owner: string): Promise<Position[]>;
  /** getProgramAccounts with a memcmp on the status byte (offset 81). */
  listPositionsByStatus(statuses: PositionStatus[]): Promise<Position[]>;
  getUser(wallet: string): Promise<UserSummary>;
}
