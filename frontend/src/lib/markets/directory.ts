import type { AssetMeta } from "./registry";

export type DirectoryGroup = "crypto" | "stocks";

export interface DirectoryAsset extends AssetMeta {
  id: string;
  group: DirectoryGroup;
  price: number | null;
  change: number | null;
  volume: number | null;
}

export interface DirectoryResponse {
  assets: DirectoryAsset[];
  missing: DirectoryGroup[];
}

export const referenceIds: Record<string, string> = {
  SOL: "solana",
  BTC: "bitcoin",
  ETH: "ethereum",
  DOGE: "dogecoin",
};
