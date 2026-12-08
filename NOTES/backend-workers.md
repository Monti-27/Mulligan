# backend workers (A3)

## Built

- `db/`: Drizzle schema (`positions`, `events`, `price_candles`, `pool_snapshots`, `users`), Postgres enums
  checked against the Zod enums, u64/i64 as `numeric(20,0)` strings. Migration `src/db/migrations/0000_init.sql`
  (drizzle-kit generate). Global `DbModule` provides `DB` (`db/db.tokens.ts`), a postgres-js client from
  `DATABASE_URL` that connects lazily and closes on shutdown. Leaderboard query `db/queries/leaderboard.ts`
  sums `positions.refund` by owner, so auto-mulligan liquidations count too.
- `infra/pyth/`: `HermesService` is the only Hermes client (`accessToken` = PYTH_API_KEY, which sends the
  Bearer header on REST and on the SSE stream). `PythPosterService` wraps PythSolanaReceiver: executor keypair
  as an Anchor wallet, `addPostPriceUpdates`, one consumer instruction, `closeUpdateAccounts: true`, `sendAll`.
- `price/` (global `PRICE_FEED`): SSE stream with a 1 s polling fallback, feeds from `listMarkets` (retried),
  PriceTick to the stream, 1-minute candles upserted on minute rollover (merge on conflict), realized sigma,
  `fetchUpdateAfter`. It uses Hermes `/v2/updates/price/{t+1}` (first update at or after) and falls back to
  latest, and always checks `publish_time > t`. Route: `GET /price/:symbol/history` (1m/5m/15m/1h, at most 300 candles).
- `executor/`: reacts to `request_*` confirmations and runs a safety scan every `EXECUTOR_SCAN_MS`. Each fill
  takes the Redis lock `lock:fill:{position}` (SET NX PX 15000, compare-and-delete release, kept after a
  success), gets the first update after `requested_at`, checks the program window, posts it and runs
  `execute_*`, then refreshes through the indexer. Failures back off; a retry skips the update it already
  tried; it stops after `cancel_after_s` or once no fresh price could pass.
  `worker-program.codama.ts` is the only file that names generated functions. It uses A2's `createPdas` and
  the owner ATA for `config.usdcMint`.
- `keeper/`: three SchedulerRegistry intervals plus a tick subscription.
  - The sigma job steps toward realized sigma, clamped to the floor and to the relative step (mirrors `sigma_step_ok`).
  - The liquidation watcher checks every tick against live positions, refreshed every 10 s, with SDK
    `pnlFor`/`isLiquidatable`. It takes the same lock, then posts a fresh price and sends `liquidate`.
  - The sweep runs `close_settled` on positions that have been final for one sweep interval.
  - The keeper never cancels.
- `indexer/`: `POST /webhooks/helius`. The webhook checks the Authorization header in constant time (sha256 +
  timingSafeEqual) and validates the body with Zod (raw or enhanced Helius shapes). It collects the writable
  non-signer accounts of program instructions, re-reads each with `CHAIN_READER.getPosition`, and upserts.
  Feed events come from status transitions; their ids are `${position}:${kind}`, insert-on-conflict-nothing,
  so only new events publish. It publishes position, feed and pool events and writes a per-minute pool snapshot.
  Refreshes are serialized per position. Exports `IndexerService.refreshPosition/refreshPool`.
- `feed/`: `GET /feed?limit`, `GET /leaderboard` (responses parsed with the ApiRoutes schemas).
- `stream/` (global `STREAM_PUBLISHER`): `GET /stream?channels=` with `@Sse()`. Every message is
  `event: <type>` plus `data: <full StreamEvent JSON>`. Routing follows the SPEC, there is a heartbeat comment
  every 15 s, and the connection is torn down on disconnect. A2 publishes `tx` events; A3 does not bridge them.

## Run

- Migrate: `cd backend && DATABASE_URL=... pnpm exec drizzle-kit migrate` (or apply `0000_init.sql`).
- Helius: devnet raw webhook (`rawDevnet`, enhanced also accepted) on `PROGRAM_ID`, URL
  `<api>/webhooks/helius`, authHeader = `HELIUS_WEBHOOK_SECRET` (sent back verbatim).
- The executor keypair pays fees for fills, liquidations, set_sigma and close_settled, so it needs devnet SOL.

Env read: PROGRAM_ID, PYTH_HERMES_URL, PYTH_API_KEY, DATABASE_URL, HELIUS_WEBHOOK_SECRET, EXECUTOR_SCAN_MS,
KEEPER_SIGMA_MS, KEEPER_SWEEP_MS, SIGMA_WINDOW_MINUTES (plus A2's SOLANA_CLIENT / REDIS / CHAIN_READER).

## Verified

- `tsc --noEmit` clean for the whole backend, against the generated `@mulligan/sdk` client. oxlint
  `--type-aware` is clean on A3 paths.
- `vitest run`, whole backend: 115 passed, 3 skipped (live Hermes). The A3 specs cover:
  - SSE routing and filtering, plus heartbeat and cleanup
  - candle aggregation and realized sigma math
  - the webhook rejects missing, wrong or near-miss headers (401) and bad bodies (400)
  - the executor never fills at or before `requested_at`, or after the window
  - the Redis lock blocks a second filler; backoff and expiry
  - feed derivation for every transition
  - Helius account extraction
  - sigma step and liquidation boundary (versus SDK `liquidationPriceE8`)
  - the Codama account layout (IDL order, PROGRAM_ID, ATA)
  - a Nest wiring spec: all A3 modules boot together, SSE frames end to end over HTTP, 400/401/404 at HTTP level
- `db.integration.spec.ts` against a real Postgres 16 (`TEST_DATABASE_URL=...`, skipped otherwise): the
  migration applies; upserts; event dedupe; leaderboard SQL; candle merge; pool snapshot; u64::MAX and
  i64::MIN round trips; webhook to DB to stream end to end.

## Not verified

- **PythSolanaReceiver does not load in this install** (blocking for fills and liquidations, see request 1).
  The ESM build fails in Node (`jito.mjs` deep import), so the poster loads the CJS build via `createRequire`.
  The CJS build then fails because jito-ts pins `@solana/web3.js` 1.77.4, which resolves rpc-websockets
  7.11.2 (no `dist/lib/client.js`). With that one path resolved, the CJS build loads and builds a transaction
  builder (checked with a resolve-hook probe outside the repo). The app still boots without it: the poster
  loads lazily and logs the error.
- Live Hermes: the sandbox proxy blocks hermes.pyth.network. `src/infra/pyth/hermes.live.spec.ts` runs with
  `HERMES_LIVE_URL=... [PYTH_API_KEY=...]`. That Hermes `/v2/updates/price/{t}` returns the first update at or
  after t is from memory; the code also checks the result and falls back to latest.
- Nothing has been sent on devnet: no real fill, set_sigma, liquidate or close_settled yet.
- Helius raw payload shape comes from Solana `getTransaction` JSON. Its exact field names were not confirmed
  against a live delivery.

## Contract-change requests

1. Root `pnpm-workspace.yaml` (coordinator): `overrides: { "@solana/web3.js@1.77.4>rpc-websockets": "7.10.0" }`.
   7.10.0 ships `dist/lib/client.js` (checked with `npm pack --dry-run`). Then `pnpm install`.
2. `Market` lacks `sigmaFloorBps` / `sigmaMaxStepBps`. The sigma job reads them with `fetchMaybeMarket`.
   Adding them to the schema or ChainReader would remove that read.
3. `ApiRoutes.leaderboard` has no `limit`, so the size is a constant (50). Suggest `query: FeedQuery` or an env var.
4. Constants still in code: Hermes poll 1 s, market retry cap 30 s, history cap 300 candles, live-position
   refresh 10 s, leaderboard 50. Heartbeat 15 s and lock 15 s come from the SPEC. Candidates for ServerEnv.
5. A2 `main.ts`: Express's default 100 kb JSON limit may cut large Helius batches; raise it for `/webhooks/helius`.
6. Settled positions leave the chain after the sweep, so `getPosition` returns null after that. History lives
   in `positions` (DB). `PositionRepo` can expose owner reads if A2 wants a fallback.
7. Health (A2) could report the executor's SOL balance; it pays the worker fees.
8. The engineering plan says the sweep "cancels stuck requests". It cannot (`cancel_request` needs the owner),
   so the UI must offer cancel after `cancel_after_s`.

The public GET /pool/history route reads the last 24 hours of indexed pool snapshots. It returns the latest observation in each occupied 15-minute interval, in time order. Each observation contains the timestamp, pool assets, protection premiums and refunds. To verify the query and the multi-wallet ranking, run src/db/db.integration.spec.ts with Vitest against a disposable PostgreSQL database.
