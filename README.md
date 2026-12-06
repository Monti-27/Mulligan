# Mulligan

A SOL perpetual on Solana where every trade can carry an optional, priced mulligan. Turn it on
for 10 minutes or 1 hour, and if the price goes against you, take the mulligan: the loss is
refunded, up to your collateral. The LP pool is the counterparty and sells the mulligan at 1.8x
its fair cost.

X: [@mulliganperps](https://x.com/mulliganperps). The codebase still uses `mulligan` for the
on-chain instruction, the `@mulligan/*` packages and internal names; only the product name changed.

Design docs: [product plan](https://claude.ai/artifact/P5XRwfdmHSDeNjQBxUakJi) ·
[engineering plan](https://claude.ai/artifact/ViNLtHUbyfAz6so32prssF) · contract: `SPEC.md`.

## Repo

| Path | What | Stack |
| --- | --- | --- |
| `program/` | On-chain program, tests, devnet config, init script | Anchor 1.2.2, Pyth receiver SDK 2.0, LiteSVM |
| `backend/` | Relayer API, executor, keeper, indexer, SSE stream | NestJS 12, Kit, Drizzle + Postgres, Upstash Redis, Helius |
| `frontend/` | Trading app | Next.js 16.4, Tailwind v4, Radix, TanStack Query, Privy, lightweight-charts v5 |
| `packages/schemas` | Zod contracts shared by backend and frontend | Zod 4 |
| `packages/sdk` | Pricing mirror, PDAs, Codama-generated client | Kit, Codama |
| `NOTES/` | Hand-off notes per area and UI screenshots | |

## See it in 2 minutes (paper mode, no backend)

```bash
pnpm install
pnpm --filter @mulligan/schemas build && pnpm --filter @mulligan/sdk build
cd frontend && cp .env.example .env.local   # NEXT_PUBLIC_DATA_MODE=paper
pnpm dev                                    # http://localhost:3000 (story) and /trade/SOL
```

Or just run `./run-mock.sh` from the repo root.

Paper mode uses real market data and the real rules:
- Prices: Coinbase SOL-USD public REST candles and websocket ticker, straight from the browser.
- Volatility: realized sigma from real 1-minute candles, same estimator as the backend keeper (`@mulligan/sdk` `realizedSigmaDailyBps`), floored like the program.
- Parameters: fees, leverage, windows, pool limits read from `program/config/devnet.json`.
- Fills, mulligans (the program's `mulligan` instruction), auto-mulligan on liquidation and pool accounting run the program's math (`frontend/src/lib/data/paper`).
- Balances and positions live in your browser (localStorage). No fake traders, feed or leaderboard rows.

## Full stack on devnet

Prerequisites: Rust (see `program/rust-toolchain.toml`), Solana CLI 4.0+ and `cargo-build-sbf` 4.6.0,
Node 22+, pnpm 10. Accounts: Helius (devnet key + webhook), Pyth Hermes API key, Privy app
(Solana, devnet), Supabase Postgres (use the **session pooler** string), Upstash Redis.

1. **Program** (from `program/`):
   ```bash
   cargo-build-sbf --arch v3 --tools-version v1.57 --manifest-path programs/mulligan/Cargo.toml --features devnet -- --locked
   MULLIGAN_REQUIRE_SO=1 cargo test --locked --features devnet
   solana-keygen pubkey target/deploy/mulligan-keypair.json
   ```
   Confirm the keypair prints `HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz`. A fresh checkout needs the existing program keypair to deploy at this address. Fund the configured wallet with devnet SOL, then deploy and verify.
   ```bash
   solana -u devnet program deploy target/deploy/mulligan.so --program-id target/deploy/mulligan-keypair.json
   solana -u devnet program show HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz
   ```
2. **Init the chain** (idempotent; reads `program/config/devnet.json`):
   ```bash
   pnpm --filter @mulligan/program init:chain -- --rpc https://api.devnet.solana.com \
     --admin-keypair ~/.config/solana/id.json \
     --rent-payer-keypair <gas wallet keypair json> --executor <executor pubkey>
   ```
   Fund the gas wallet and the executor with devnet SOL.
3. **Backend**: `cp backend/.env.example backend/.env`, fill it in, then
   ```bash
   cd backend && pnpm exec drizzle-kit migrate && pnpm build && pnpm start:prod
   ```
   Create a Helius devnet raw webhook on the program id pointing at `<api>/webhooks/helius`
   with authHeader = `HELIUS_WEBHOOK_SECRET`.
4. **Frontend**: in `frontend/.env.local` set `NEXT_PUBLIC_DATA_MODE=live`, `NEXT_PUBLIC_API_URL`,
   `NEXT_PUBLIC_PRIVY_APP_ID`, then `pnpm dev`.

## Checks

```bash
pnpm turbo run build --filter=@mulligan/schemas --filter=@mulligan/sdk --filter=backend --filter=frontend
(cd packages/sdk && pnpm test) && (cd backend && pnpm test) && (cd frontend && pnpm exec vitest run)
(cd program && cargo test --features devnet)
```

## Status

Verified in the build environment: all TypeScript builds, 304 TS tests (sdk 166, backend 110,
frontend 28), program host tests (25 unit + 13 fixture), lint clean, backend boots with every
module wired, production frontend renders in mock mode.

Not yet verified (needs your machine or real accounts): the SBF build and the 28 LiteSVM tests
running against the `.so`, devnet deploy and init, live Pyth/Helius/Privy/Upstash/Supabase
traffic, and whether Privy's embedded wallet signs raw message bytes (one-branch switch in
`frontend/src/lib/data/live/sign-submit.ts` if not). Details per area are in `NOTES/`.
