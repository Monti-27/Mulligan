/**
 * Display metadata for assets and markets. On-chain parameters (leverage, windows, fees) come
 * from the data source; this file only says how a market looks and where its public price
 * feed lives. Add a market here and in program/config to list it.
 */

export interface AssetMeta {
  symbol: string;
  name: string;
  icon: string;
}

export const ASSETS = {
  SOL: { symbol: "SOL", name: "Solana", icon: "/tokens/sol.png" },
  BTC: { symbol: "BTC", name: "Bitcoin", icon: "https://coin-images.coingecko.com/coins/images/1/small/bitcoin.png" },
  ETH: { symbol: "ETH", name: "Ethereum", icon: "https://coin-images.coingecko.com/coins/images/279/small/ethereum.png" },
  DOGE: { symbol: "DOGE", name: "Dogecoin", icon: "https://coin-images.coingecko.com/coins/images/5/small/dogecoin.png" },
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

const perpetuals = [ASSETS.SOL, ASSETS.BTC, ASSETS.ETH, ASSETS.DOGE];

export const MARKETS: Record<string, MarketMeta> = Object.fromEntries(
  perpetuals.map((base) => [base.symbol, {
    symbol: base.symbol,
    ticker: `${base.symbol}-PERP`,
    base,
    quote: ASSETS.USDC,
    priceDecimals: base.symbol === "DOGE" ? 5 : 2,
    referenceFeed: { venue: "coinbase", product: `${base.symbol}-USD` },
  }]),
);

export function marketMeta(symbol: string): MarketMeta | undefined {
  return MARKETS[symbol.toUpperCase()];
}

export const DEFAULT_MARKET = "SOL";
