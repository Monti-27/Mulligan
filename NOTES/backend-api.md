# backend-api (A2)

## What's built

All A2 paths from SPEC 1. Class names unchanged, `app.module.ts` untouched.

- `config/`: `AppConfigModule` (global) provides `APP_CONFIG = parseServerEnv(process.env)`. It loads `./.env` with `process.loadEnvFile()` if the file exists. Blank values count as unset, so a copied `.env.example` falls back to the schema defaults. A bad env throws `InvalidEnvError` that lists `KEY: problem` lines without echoing values. `main.ts` prints that and exits 1 (`abortOnError: false`).
- `infra/solana/`: `SolanaModule` (global) provides:
  - `SOLANA_CLIENT`: Kit rpc and subscriptions from the Helius URLs, gas and executor `KeyPairSigner`s from base58 or JSON-array secrets, web3.js `Connection` and executor `Keypair` twins, `getLatestBlockhash`, `sendWireTransaction` (preflight at confirmed), and `confirmSignature`. Confirmation uses a signature subscription plus one status read. Default timeout is `PENDING_TX_TTL_S * 1000`.
  - `MULLIGAN_PROGRAM`: `program-types.ts` holds the interface. `program.ts` is the only file that imports the Codama client.
  - `pdas.ts`: SPEC 3.1 seeds against the env `PROGRAM_ID`.
- `infra/redis/`: `RedisModule` (global) provides `REDIS` (Upstash).
- `common/`: `ApiException`, `AllExceptionsFilter` and the validation pipe. The filter maps errors to `ApiError` like this:
  - Zod errors become `400 invalid_request` with `details: [{path, message}]`.
  - Anchor custom errors 6000..6022 (SPEC 3.5 order) become stable snake_case codes with human messages and matching statuses, read from the Kit cause chain or from raw `{InstructionError:[i,{Custom:n}]}`.
  - Blockhash expired becomes `410 tx_expired`. Gas wallet out of SOL becomes 503.
  - Anything unknown becomes `500 internal_error` with no leak.

  The request-id middleware honours `x-request-id`, echoes it, and logs one line per request with `rid=` and the user. `configureHttpApp()` is shared by `main.ts` and tests.
- `auth/` (global): `PrivyAuthGuard` checks `Bearer` and calls `PrivyClient.utils().auth().verifyAccessToken`, then sets `req.userId`. `@Authed({ rateLimit })` and `@UserId()` are the decorators. `RateLimitService` uses Upstash sliding windows: `trades` at `RATE_LIMIT_TRADES_PER_MIN`/1m and `faucet` at `RATE_LIMIT_FAUCET_PER_DAY`/1d. A blocked request gets 429 plus `Retry-After`.
- `markets/` (global): `CHAIN_READER` = `ChainReaderService`.
  - Lists use `getProgramAccounts` with discriminator memcmp at 0, owner at 8 and status at 81. The discriminator filter matters because `UserAccount.owner` is also at offset 8.
  - Mapping lives in `account-mappers.ts`. Leverage is recovered as `ceil(size*10/collateral)`, exact when collateral > 10 base units. `liquidationPriceE8` comes from `@mulligan/sdk` and is set only for open, pending_close and pending_mulligan.
  - `markPriceE8` comes from `PRICE_FEED.latest`, resolved lazily through `ModuleRef`, so A3's price module may inject `CHAIN_READER` without a DI cycle.
  - Routes: `GET /markets`, `GET /markets/:symbol`.
- `positions/`, `users/`, `pool/`: `GET /positions?owner`, `GET /positions/:address`, `GET /users/:wallet` (USDC and LP balances via ATAs of each mint's owning token program; zero state for fresh wallets), `GET /pool` (LP supply from the mint), `POST /pool/deposit`, `POST /pool/withdraw`. Withdraw pre-checks `withdrawKeepsUtilization`.
- `trade/`: `POST /trade/quote` runs the SDK `quote` at the `PRICE_FEED` mark (503 `price_unavailable` without one).
  - `open` runs the same `quote` with `markE8 = acceptablePriceE8` as a pre-check, so pause, leverage, collateral, size and window errors come back before signing. The nonce is `UserAccount.next_nonce` or 0.
  - `close`, `mulligan` and `cancel` check owner, status, mulligan window and the `cancel_after_s` rule first.
- `faucet/`: `POST /faucet` checks the on-chain cooldown first (429 `faucet_cooldown` with `canFaucetAt`), plus the per-user daily limit.
- `tx/`: `TxBuilderService` compiles a v0 message with the gas wallet as fee payer and rent_payer. It refuses any signer other than gas and wallet, and stores `tx:pending:{id}` (message, wire, wallet, userId, kind, position, expiresAt) with TTL `PENDING_TX_TTL_S`.

  `POST /tx/submit` works in this order:
  1. Unknown or expired id gives 410. Another Privy user gives 403.
  2. It accepts exactly one of `signature` (base58, node:crypto Ed25519 over the stored bytes with the raw 32-byte key) or `signedTransaction` (message bytes must equal the stored ones byte for byte, then the wallet signature is verified).
  3. An NX lock `tx:submitted:{id}` makes a second submit return 409. The lock is released only if the send throws.
  4. The gas wallet signs, signatures go in the message's signer order, the tx is sent, and it returns `{signature, status:'submitted'}`.
  5. In the background it confirms, then emits `TxEventBus` and publishes a `tx` StreamEvent.
- `health/`: `GET /health` (always 200, `ok` or `degraded`) checks rpc slot, redis ping, a fresh price per market (age ≤ on-chain `max_price_age_s`), and the gas wallet against `GAS_WALLET_MIN_SOL`. `executorLagSeconds` is the age of the oldest pending request, with ok ≤ `max_fill_delay_s`.
- All POSTs answer 200. Every response is parsed with its `ApiRoutes` schema.

## Run

```
pnpm --filter @mulligan/schemas build && pnpm --filter @mulligan/sdk build
cd backend && cp .env.example .env   # fill the values below
```
Boot is the coordinator's step (no `nest start` on the shared box). Port comes from `PORT`.

Env (validated by `ServerEnv`): `CORS_ORIGINS`, `PROGRAM_ID`, `HELIUS_RPC_URL`, `HELIUS_WS_URL`, `GAS_WALLET_SECRET` and `EXECUTOR_SECRET` (64-byte, base58 or JSON array), `GAS_WALLET_MIN_SOL`, `PRIVY_APP_ID`, `PRIVY_APP_SECRET`, `PRIVY_JWT_VERIFICATION_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `PENDING_TX_TTL_S`, `RATE_LIMIT_TRADES_PER_MIN`, `RATE_LIMIT_FAUCET_PER_DAY`. The rest are required by the schema for A3.

## Verification (2026-12-02)

- `tsc --noEmit -p tsconfig.json`: 0 errors in the whole backend, including `program.ts` against the generated client A5 shipped.
- `vitest run` on my paths: 9 files, 52 tests pass. Coverage:
  - Config refuses bad env.
  - Keys parse.
  - Error mapping and the filter.
  - Auth guard over HTTP: missing, malformed and invalid tokens; valid token; 429.
  - tx submit: valid signature, valid signed wire, tampered message, wrong signer, unknown and expired id, double submit, retry after a failed send, another session, failed confirmation goes to the bus and stream.
  - Quote route: validation details, happy path, rule mapping, 404, 503; `/trade/open` needs auth.
  - ChainReader mapping on fixtures.
  - `program.ts` against real `@mulligan/sdk`: PDAs equal SDK finders; request_open account order, roles and args; all 7 user instructions compile with only gas and owner as signers.
  - Generated-codec bytes: owner at offset 8, status at 81, decode, gPA filters.
  - DI wiring of all A2 modules over HTTP.
- `oxlint --type-aware` on my paths: clean.

## Not verified

- No live devnet, Privy, Upstash or Helius calls. Nothing has been sent on chain.
- Server not booted. A3's `PRICE_FEED` and `STREAM_PUBLISHER` must be global providers: `TradeService`, `HealthService` and `TxSubmitService` inject them directly.
- Ratelimit behaviour against a real Upstash instance.

## For other agents

- `owner_usdc` convention: the user's associated token account for `config.usdc_mint` under the classic token program. The program uses `token::` constraints, so A3's `execute_*` must pass the same account. Faucet and lp_withdraw create it (`init_if_needed`). request_open fails if the user never used the faucet.
- `MULLIGAN_PROGRAM` (from `infra/solana/program-types.ts`, global) is available to A3 for decoded reads if useful.

## Contract notes / requests

1. SPEC 3.5 has no slippage error. Close slippage on chain sets `reject_reason = slippage` and returns the position to Open, so "Price moved past your limit" belongs to the UI mapping of `rejectReason`, not to an API error.
2. Optional env `TX_CONFIRM_TIMEOUT_S`. Confirmation currently reuses `PENDING_TX_TTL_S`.
3. The `wallet` in POST bodies is not tied to the Privy user's linked wallets. Safety comes from the wallet signature at `/tx/submit`, and submit is bound to the Privy user who built the tx. If needed, add a linked-wallet check via the Privy users API.
4. `backend/AGENTS.md` describes `ObserveModule` in `app.module.ts`, but app.module does not import it, so no telemetry is wired.
