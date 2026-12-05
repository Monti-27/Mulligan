/**
 * Display metadata for assets and markets. On-chain parameters (leverage, windows, fees) come
 * from the data source; this file only says how a market looks and where its public price
 * feed lives. Add a market here and in program/config to list it.
 */

export interface AssetMeta {
  symbol: string;
  name: string;
  /** Official logo, served from /public (sourced from the Solana token list). */
  icon: string;
}

export const ASSETS = {
  SOL: { symbol: "SOL", name: "Solana", icon: "/tokens/sol.png" },
  USDC: { symbol: "USDC", name: "USD Coin", icon: "/tokens/usdc.png" },
} as const satisfies Record<string, AssetMeta>;

export interface MarketMeta {
  symbol: string;
  /** Ticker as shown in the UI, e.g. SOL-PERP. */
  ticker: string;
  base: AssetMeta;
  quote: AssetMeta;
  priceDecimals: number;
  /** Public reference feed used in paper mode. Live mode prices with Pyth through the backend. */
  referenceFeed: { venue: "coinbase"; product: string };
}

export const MARKETS: Record<string, MarketMeta> = {
  SOL: {
    symbol: "SOL",
    ticker: "SOL-PERP",
    base: ASSETS.SOL,
    quote: ASSETS.USDC,
    priceDecimals: 2,
    referenceFeed: { venue: "coinbase", product: "SOL-USD" },
  },
};

export function marketMeta(symbol: string): MarketMeta | undefined {
  return MARKETS[symbol.toUpperCase()];
}

export const DEFAULT_MARKET = "SOL";
