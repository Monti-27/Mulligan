# Frontend UI (A4)

## 1. Design brief

### What the leading perp UIs do (research, 2026-12-02)

- **Hyperliquid**: one-screen terminal, no banners or promos competing with the trading modules.
  Header row: pair selector, then label-over-value stats (mark, oracle, 24h change, volume, OI,
  funding). Chart center, book column, ticket right. Ticket order: margin mode and leverage
  buttons, Market/Limit/Pro tabs, Buy-Long / Sell-Short segmented, "available to trade", size
  input with a % slider, reduce-only and TP/SL, then summary rows (liquidation price, order
  value, margin required, slippage, fees) and one full-width CTA. Bottom tabs with counts
  (Positions, Open orders, Balances, history tabs). Position columns: size, entry, mark,
  PnL (ROE), margin, liq price, close. Dense, built for speed over hand-holding.
- **Phoenix** (phoenix.trade, judge): black theme (#000), one orange brand accent, nav
  Trade / Portfolio / Rewards / Leaderboard. Market stats: mark, index, 24h change ($ and %),
  volume, OI, funding, with a "show market stats" toggle. Ticket: Cross, Market/Limit/Advanced,
  Long/Short, size with MAX, leverage, reduce-only, TP/SL; summary: est. liquidation, expected
  price, order value, margin required, slippage, fees. Bottom tabs carry counts and an empty
  state "Connect a wallet to view open positions". Keyboard shortcuts for panels.
- **Jupiter Perps**: pool counterparty like Mulligan, so no order book. Flow: market, Long/Short,
  "you're paying" collateral, leverage slider with marks, summary (size, entry, liq price,
  fees), CTA "Open Long". Stats strip shows price, 24h move, high/low. Closest structural match.
- **Drift Lite, Aster Simple, Lighter simple/mobile**: simple mode means market orders only,
  fewer stats, big Long/Short, fast in and out; pro mode adds the book and order types.
  Lighter mobile: clear and lightweight, order lines on the chart, large buy/sell markers.
- **Mobile pattern** everywhere: chart on top, sticky Long/Short at the bottom that opens a
  sheet, positions as stacked cards.

### Decisions for Mulligan ("calm control")

- **Layout (desktop)**: top bar 52 px; market stats card; main grid `[chart + positions | ticket
  360 px]`; a 32 px activity strip at the bottom (Hyperliquid-style status footer). Panels are
  14 px cards on #0A0A0B with 8 px gutters. No order book (pool counterparty), so the chart gets
  the room, like Jupiter. Desktop trade view fits the viewport, no page scroll.
- **Ticket = simple mode**: market orders only. Mulligan is the differentiator, not order types.
  Order: Long/Short segmented, collateral (available balance, 25 / 50 / Max chips), leverage
  slider with marks derived from market min/max, Mulligan segmented (Off / 10 min / 1 h, each with
  its live price), summary rows, one CTA "Long SOL · Mulligan $1.98" in the side color.
- **Type**: Geist Sans 13 px UI base, 12 px labels in muted, sentence case (no all-caps noise).
  Every number in Geist Mono with tabular figures; mark price 22 px.
- **Color**: neutrals from the token set; green/red only for direction and P&L; lime #C6F432
  only for mulligan (toggle, countdown ring, entry line while protected, receipt). Primary CTA is
  filled with the side color and dark text (Hyperliquid/Phoenix habit).
- **Density**: 36-40 px inputs, 32 px chips/segments, 12-16 px card padding, 1 px hairlines.
- **Motion**: 150-250 ms, ease-out. Price flash (tint 150 ms) on tick, live last-price pulse on
  the chart, ring drains linearly and pulses under 60 s. Signature moment: chart loss band
  collapses into the entry line and the trade path retracts to the entry marker (600 ms),
  P&L counts to $0.00, row flips into the receipt. `prefers-reduced-motion`: fades only.
- **States**: skeletons that match final geometry, empty states that point to the faucet,
  disabled CTAs that say why ("Sign in to trade", "Minimum $1.00", "Not enough USDC").

## 2. What is built

Run: `cd frontend && pnpm exec next dev -p 3100` (`.env.local` has `NEXT_PUBLIC_DATA_MODE=mock`).

- **Shell** (`app/layout.tsx`, `components/shell/*`): sticky top bar with wordmark, market
  selector (dropdown from `useMarkets`), nav (Trade / Pool / Leaderboard, second row on mobile),
  USDC balance, "Get test USDC" (`useFaucet`, cooldown tooltip from `canFaucetAt`), Sign in /
  wallet menu (copy, sign out). `AppProviders`, Radix tooltip provider, sonner `Toaster`.
  `app/icon.svg` replaces the Next favicon; unused Next SVGs removed from `public/`.
- **/trade/[symbol]** (`features/trade/components/trade-screen.tsx`): desktop fits the viewport.
  - Stats bar: mark with up/down flash, change/high/low over the last 24 h of `usePriceHistory`
    (label says the real span, e.g. "6h" in mock), L/S open interest with ratio bar, mulligan price
    as % of size per window, daily vol, oracle confidence, max position.
  - Chart (`features/price/components/*`, lightweight-charts v5 via `next/dynamic` ssr:false):
    area/candles toggle, 1m/5m/15m/1h, live ticks from `usePrice`, entry line (lime while the
    mulligan is live) + liquidation line + entry marker for the selected (or newest) position.
  - Ticket (`ticket-form.tsx`, `ticket-schema.ts`): RHF + zodResolver, schema built from market
    limits and balance. Long/Short, collateral with 25/50/Max (Max solves for fees + premium),
    leverage slider with marks from min/max, Mulligan Off / 10 min / 1 h with live `useQuote`
    prices (% of size before a size is typed), summary rows, slippage menu, CTA
    "Long SOL · Mulligan $3.96". Disabled states say why; quote errors (A5's ApiError messages)
    show in the CTA. Account summary under the ticket.
  - Positions (Open / History tabs): responsive rows (table on desktop, cards below lg), live
    P&L, Mulligan pill whose outline drains to `mulliganUntil` (pulses under 60 s, "Mulligan expired"),
    Close, Cancel after `cancelAfterS`, pending shimmer for opening/closing/mulliganing.
  - Activity strip from `useFeed` (new events slide in, no marquee).
  - Mobile: chart first, sticky Long/Short bar opens the ticket in a vaul drawer.
- **Mulligan moment**: the chart zooms onto the trade, the loss band collapses into the lime entry
  line while a lime head retraces the path to the entry marker ("Rewound to entry · $142.49"),
  the P&L counts to $0.00, then the row flips into "Mulliganed. $2.95 back" with Share (native share
  or copy link) and Receipt. Reduced motion: no zoom, fades only. State is UI-only in
  `features/positions/components/position-ui-store.ts` (zustand).
- **/receipt/[position]**: ticket stub with notched perforation; `opengraph-image.tsx` renders a
  static stub with the route param (Geist TTFs read from `node_modules/geist`).
- **/pool**: TVL, premiums in, refunds out, net; utilization meter vs cap; your liquidity;
  deposit and withdraw cards (`useLpDeposit` / `useLpWithdraw`, withdrawable from the SPEC 3.4 rule).
- **/leaderboard**: "Most money saved" table, your stats, your row highlighted.
- Primitives in `components/ui` (Radix unified, cva, cn): button, card, segmented, slider, tabs,
  tooltip, dropdown, drawer, toaster, amount input, skeleton, stat, `useNow` shared clock,
  `useElementSize`, `ClientGate` (used only inside Suspense boundaries, see gaps).

Verified: `pnpm exec next build` passes, `pnpm exec eslint src` clean, `tsc --noEmit` clean,
no console errors in any captured flow (desktop and 390 px).

## 3. Screenshots (`NOTES/screenshots/`)

desktop-trade-signed-out, desktop-trade-open-positions (ring running, filled ticket),
desktop-pending-fill, desktop-mulligan-rewind, desktop-mulligan-receipt, receipt-page,
receipt-og-image, pool, leaderboard, mobile-trade, mobile-ticket-drawer, mobile-positions,
mobile-mulligan-receipt.

## 4. Known gaps

- Slippage presets (0.1 / 0.5 / 1 %, default 0.5 %) are UI constants in `ticket-math.ts`; no
  config value exists for them yet.
- Liquidation lines can sit outside the chart's auto-scaled range (they still have axis labels
  when in view). No order book or funding (not in the product).
- `ClientGate` wraps the trade and receipt screens and the top-bar market selector: content inside
  Suspense boundaries hydrates after mock queries resolve, which would otherwise mismatch the
  server skeleton.
- Receipts in mock mode only exist in the tab that made them (data is in memory), so a shared
  link opened elsewhere shows "Receipt not found". The OG image never needs data.
- `next dev` wrote `frontend/AGENTS.md` (Next's agent rules). Not mine; coordinator can keep it or
  set `agentRules: false` in next.config.
- Leaderboard in mock is fixture data, so the signed-in user never appears in it.

## 5. Requests for A5 / coordinator

- Optional: a `defaultSlippageBps` in PublicConfig (or env) so the ticket default isn't a UI constant.
- Optional: `usePriceHistory` with a 24 h window (from/to) so the stats bar can always say "24h".
- Privy modal: keep `theme: "dark"`; please use a neutral accent (#EDEDEF), since lime is reserved
  for mulligan in this UI.

## Trading workspace sidebar

Open `/trade/SOL` to use the matte-black terminal. The desktop market sidebar starts as an icon rail. Its toggle remembers the chosen width state, and the chart toolbar can expand the chart across the workspace. On mobile, Market details opens a side drawer.

Browser checks covered keyboard and pointer toggles, canvas resizing, draft preservation, mobile focus restoration, desktop paper fills and protection receipts, and mobile short closes. The production build and frontend unit tests passed. Devnet execution was not exercised.
