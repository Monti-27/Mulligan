/** Owner: A5. Every TanStack Query key in the app lives here. */
export const queryKeys = {
  landingSolHistory: () => ["landing", "SOL-USD", "5m"] as const,
  markets: () => ["markets"] as const,
  pool: () => ["pool"] as const,
  user: (wallet: string) => ["user", wallet] as const,
  positions: (owner: string) => ["positions", owner] as const,
  position: (address: string) => ["position", address] as const,
  history: (symbol: string, resolution: string) => ["history", symbol, resolution] as const,
  price: (symbol: string) => ["price", symbol] as const,
  feed: (limit: number) => ["feed", limit] as const,
  leaderboard: () => ["leaderboard"] as const,
  quote: (key: string) => ["quote", key] as const,
};
