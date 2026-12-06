/**
 * Every outside number on the landing page, with where it came from and when.
 * Sections reference these by id so a figure and its source never drift apart.
 */
export interface Source {
  id: string;
  publisher: string;
  title: string;
  url: string;
  /** Publication date, ISO (month precision where the day is not stated). */
  date: string;
}

export const SOURCES = {
  oct10Decrypt: {
    id: "oct10Decrypt",
    publisher: "Decrypt, citing CoinGlass",
    title: "Record $19 billion in crypto liquidations in 24 hours",
    url: "https://decrypt.co/343941",
    date: "2025-10-10",
  },
  oct10Count: {
    id: "oct10Count",
    publisher: "Moneycontrol, citing CoinGlass",
    title: "1,618,240 traders liquidated, $19.13 billion, over $7 billion in under an hour",
    url: "https://tr.tradingview.com/news/moneycontrol%3A67033973e094b%3A0-crypto-sees-more-than-6-billion-in-liquidations",
    date: "2025-10-11",
  },
  oct10Longs: {
    id: "oct10Longs",
    publisher: "Blockworks, citing CoinGlass",
    title: "$16.8 billion of the liquidations were on the long side",
    url: "https://blockworks.com/news/crypto-liquidations-drive-historic-market-turbulence",
    date: "2025-10",
  },
  dealCancellationLaunch: {
    id: "dealCancellationLaunch",
    publisher: "easyMarkets",
    title: "easyMarkets launches dealCancellation",
    url: "https://www.easymarkets.com/au/about/company/easymarkets-launches-risk-free-trading-dealcancellation/",
    date: "2016-06-27",
  },
  dealCancellationHours: {
    id: "dealCancellationHours",
    publisher: "Finance Magnates",
    title: "easyMarkets extends dealCancellation to 1, 3 and 6 hours",
    url: "https://www.financemagnates.com/forex/products/easymarkets-extends-dealcancellation-tool-duration-to-6-hours/",
    date: "2020-04-15",
  },
  coinbaseCandles: {
    id: "coinbaseCandles",
    publisher: "Coinbase Exchange API",
    title: "Public product candles and ticker feed (paper-mode prices)",
    url: "https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles",
    date: "2026-12-02",
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
