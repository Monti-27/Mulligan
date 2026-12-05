import type { Position, PriceTick, UnsignedTx } from "@mulligan/schemas";

/** Schema-valid sample payloads for live-mode tests. */

export const OWNER = "So11111111111111111111111111111111111111112";
export const OTHER = "SysvarRent111111111111111111111111111111111";
export const POSITION_ADDRESS = "SysvarC1ock11111111111111111111111111111111";

export const tick = (priceE8: string, publishTime = Math.floor(Date.now() / 1000)): PriceTick => ({
  symbol: "SOL",
  priceE8,
  confE8: "1000",
  price: Number(priceE8) / 1e8,
  publishTime,
});

export const position = (owner = OWNER): Position => ({
  address: POSITION_ADDRESS,
  owner,
  market: OTHER,
  symbol: "SOL",
  nonce: "0",
  side: "long",
  status: "open",
  collateral: "100000000",
  sizeUsd: "1000000000",
  leverageX10: 100,
  entryPriceE8: "14000000000",
  openedAt: 1,
  mulliganWindowSeconds: 600,
  mulliganUntil: 601,
  mulliganPremium: "1980741",
  mulliganCap: "100000000",
  requestedAt: 1,
  acceptablePriceE8: "14100000000",
  exitPriceE8: null,
  pnl: "0",
  refund: "0",
  feesPaid: "600000",
  closedAt: null,
  rejectReason: null,
  liquidationPriceE8: "12700000000",
});

export const unsignedTx = (): UnsignedTx => ({
  txId: "3f0c3d5e-8c55-4c55-9a43-0d8a2a3b6b1e",
  message: "AQID",
  transaction: "BAUG",
  position: POSITION_ADDRESS,
  expiresAt: 2_000_000_000,
});
