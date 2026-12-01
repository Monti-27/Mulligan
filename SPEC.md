# Mulligan: build contract (SPEC)

This file is the single source of truth every agent builds against. If code and this file
disagree, this file wins. Do not edit SPEC.md, `packages/schemas`, or `backend/src/contracts`
unless you own them (see Ownership). If you need a contract change, write it to
`NOTES/<your-area>.md` and keep building against the current contract.

Product: a SOL perpetual on Solana devnet where every trade can carry an optional, priced
"mulligan" for a short window (10 min or 1 h). Mulligan refunds the trade's loss, capped at the
collateral. The pool (LPs) is the counterparty. Test USDC only. Full design:
product plan https://claude.ai/artifact/P5XRwfdmHSDeNjQBxUakJi and engineering plan
https://claude.ai/artifact/ViNLtHUbyfAz6so32prssF.

---

## 1. Ownership (who may edit what)

| Agent | Owns (may create and edit) | Must not touch |
| --- | --- | --- |
| A1 Program | `program/**` | everything else |
| A2 Backend API | `backend/src/main.ts`, `backend/src/config/**`, `backend/src/common/**`, `backend/src/infra/solana/**`, `backend/src/infra/redis/**`, `backend/src/modules/{auth,markets,positions,users,trade,tx,faucet,pool,health}/**`, backend unit tests for those | A3 folders, contracts, frontend, packages |
| A3 Backend workers | `backend/src/infra/pyth/**`, `backend/src/infra/helius/**`, `backend/src/db/**`, `backend/drizzle.config.ts`, `backend/src/modules/{price,executor,keeper,indexer,feed,stream}/**`, tests for those | A2 folders, contracts, frontend, packages |
| A4 Frontend UI | `frontend/src/app/**`, `frontend/src/components/**`, `frontend/src/features/*/components/**`, `frontend/src/app/globals.css`, `frontend/public/**`, `frontend/components.json` | hooks, lib, providers, packages, backend |
| A5 Data + SDK | `packages/sdk/**`, `frontend/src/lib/**`, `frontend/src/providers/**`, `frontend/src/features/*/hooks/**` | components, app routes, backend, program |
| Coordinator | `SPEC.md`, `AGENTS.md`, `packages/schemas/**`, `backend/src/contracts/**`, `backend/src/app.module.ts`, root config | |

Shared dependencies: add packages only to the `package.json` of the app you own
(`pnpm --filter <app> add <pkg>`). Never edit the root `package.json` or another app's.

---

## 2. Units and conventions

- USDC amounts: integer base units, 6 decimals. In JSON always a decimal string (`"1000000"` = $1).
- Prices: integer, 8 decimals ("e8"). In JSON a decimal string. Display-only floats are allowed in
  chart candles and SSE price ticks (field `price`), never in money math.
- Signed amounts (pnl): decimal string that may start with `-`.
- Rates: basis points (1 bp = 0.01%). Leverage: `leverageX10` integer (20 = 2.0x, 200 = 20x).
- Time: unix seconds (integer).
- Addresses: base58 strings.
- No tunable number lives in code. Program parameters come from `program/config/devnet.json`
  via the init script. Server values come from env (schema in `packages/schemas/src/env.ts`).
  The frontend reads limits from the API (Market/Config), never hard-codes them.
- The only math constant in code: ATM factor 1/sqrt(2*pi) = `3_989_423` scaled by 1e7.

---

## 3. Program (`mulligan`, Anchor 1.2.2, `pyth-solana-receiver-sdk` 2.0.0)

Cargo feature `devnet` enables `create_test_mint` and `faucet`.

### 3.1 PDA seeds (byte strings)

| Account | Seeds |
| --- | --- |
| Config | `b"config"` |
| Pool | `b"pool"` |
| Vault (USDC token account, authority = Pool PDA) | `b"vault"` |
| LP mint (6 decimals, authority = Pool PDA) | `b"lp_mint"` |
| Test USDC mint (devnet only, 6 decimals) | `b"test_usdc"` |
| Mint authority for test USDC | `b"mint_authority"` |
| Market | `b"market"`, symbol utf8 bytes (1..=8 bytes, e.g. `b"SOL"`) |
| UserAccount | `b"user"`, owner pubkey |
| Position | `b"position"`, owner pubkey, nonce `u64` little-endian |

### 3.2 Accounts (field order is fixed: indexers depend on byte offsets)

```rust
pub struct Config {
    pub admin: Pubkey, pub executor: Pubkey, pub rent_payer: Pubkey, pub usdc_mint: Pubkey,
    pub open_fee_bps: u16, pub close_fee_bps: u16, pub protocol_share_bps: u16,
    pub mulligan_markup_bps: u32, pub max_price_age_s: u32, pub max_fill_delay_s: u32,
    pub cancel_after_s: u32, pub max_conf_bps: u16, pub faucet_amount: u64,
    pub faucet_cooldown_s: u32, pub paused: bool, pub bump: u8,
}
pub struct Pool {
    pub vault: Pubkey, pub lp_mint: Pubkey,
    pub total_assets: u64,      // LP-owned assets
    pub reserved: u64,          // sum of open positions' reserves
    pub escrow: u64,            // funds held for pending requests
    pub collateral_locked: u64, // collateral of open positions
    pub protocol_fees: u64,     // protocol share, withdrawable by admin
    pub fees_earned: u64, pub premiums_earned: u64, pub refunds_paid: u64,
    pub max_utilization_bps: u16, pub bump: u8, pub vault_bump: u8, pub lp_mint_bump: u8,
}
// Invariant: vault.amount == total_assets + escrow + collateral_locked + protocol_fees
pub struct MulliganWindow { pub seconds: u32, pub sqrt_day_fraction_1e6: u32, pub enabled: bool }
pub struct Market {
    pub symbol: [u8; 8], pub symbol_len: u8, pub feed_id: [u8; 32],
    pub sigma_daily_bps: u32, pub sigma_floor_bps: u32, pub sigma_max_step_bps: u32,
    pub sigma_updated_at: i64, pub long_oi: u64, pub short_oi: u64, pub max_oi_bps: u16,
    pub max_position_usd: u64, pub min_collateral: u64, pub min_leverage_x10: u16,
    pub max_leverage_x10: u16, pub maintenance_bps: u16, pub max_profit_bps: u16,
    pub mulligan_windows: [MulliganWindow; 4], pub bump: u8,
}
pub struct UserAccount {
    pub owner: Pubkey, pub next_nonce: u64, pub last_faucet_at: i64,
    pub trades: u32, pub mulligans: u32, pub total_refunded: u64, pub bump: u8,
}
pub enum Side { Long, Short }                 // u8: 0, 1
pub enum PositionStatus {                     // u8
    PendingOpen, Open, PendingClose, PendingMulligan, // 0..3
    Closed, Mulliganed, Liquidated, Rejected, Cancelled // 4..8
}
pub enum PendingKind { None, Open, Close, Mulligan } // u8: 0..3
pub struct Position {
    pub owner: Pubkey, pub market: Pubkey, pub nonce: u64, pub side: Side,
    pub status: PositionStatus,               // byte offset 81 (8 disc + 32 + 32 + 8 + 1)
    pub collateral: u64, pub size_usd: u64, pub entry_price: u64, pub opened_at: i64,
    pub mulligan_window_index: u8,                // 255 = no mulligan
    pub mulligan_until: i64, pub mulligan_premium: u64, pub mulligan_cap: u64, pub reserved: u64,
    pub pending: PendingKind, pub requested_at: i64, pub acceptable_price: u64, pub escrow: u64,
    pub exit_price: u64, pub pnl: i64, pub refund: u64, pub fees_paid: u64, pub closed_at: i64,
    pub reject_reason: u8,                    // 0 none, 1 slippage, 2 size, 3 oi cap, 4 utilization
    pub bump: u8,
}
```

Owner field of Position is at byte offset 8 (for `memcmp` filters). Status at offset 81.

### 3.3 Instructions (snake_case names are final; Codama derives TS names from them)

| Instruction | Signers | Args |
| --- | --- | --- |
| `create_test_mint` (devnet) | admin | none |
| `initialize` | admin | `InitializeArgs { executor, rent_payer, open_fee_bps, close_fee_bps, protocol_share_bps, mulligan_markup_bps, max_price_age_s, max_fill_delay_s, cancel_after_s, max_conf_bps, faucet_amount, faucet_cooldown_s, max_utilization_bps }` (+ account `usdc_mint`) |
| `update_config` | admin | `UpdateConfigArgs` (every field of InitializeArgs as `Option`, plus `paused: Option<bool>`) |
| `create_market` | admin | `CreateMarketArgs { symbol: String, feed_id: [u8;32], sigma_daily_bps, sigma_floor_bps, sigma_max_step_bps, max_oi_bps, max_position_usd, min_collateral, min_leverage_x10, max_leverage_x10, maintenance_bps, max_profit_bps, mulligan_windows: Vec<MulliganWindowArgs { seconds: u32, sqrt_day_fraction_1e6: u32 }> }` |
| `update_market` | admin | `symbol: String`, `UpdateMarketArgs` (Options) |
| `set_sigma` | executor | `sigma_daily_bps: u32` |
| `faucet` (devnet) | owner, rent_payer | none |
| `lp_deposit` | owner, rent_payer | `amount: u64` |
| `lp_withdraw` | owner, rent_payer | `shares: u64` |
| `request_open` | owner, rent_payer | `RequestOpenArgs { nonce: u64, side: Side, collateral: u64, leverage_x10: u16, mulligan_window_index: Option<u8>, acceptable_price: u64 }` |
| `execute_open` | executor | none (+ `price_update: Account<PriceUpdateV2>`) |
| `request_close` | owner | `acceptable_price: u64` |
| `execute_close` | executor | none (+ price_update) |
| `request_mulligan` | owner | none |
| `execute_mulligan` | executor | none (+ price_update) |
| `liquidate` | any signer | none (+ price_update) |
| `cancel_request` | owner | none |
| `close_settled` | any signer | none (rent goes to `config.rent_payer`) |
| `withdraw_protocol_fees` | admin | `amount: u64` |

Rules:
- `rent_payer` (the backend gas wallet) pays rent for UserAccount, Position and token accounts
  created on a user's behalf. Settled positions close back to `rent_payer`.
- `request_open`: `nonce` must equal `user.next_nonce` (UserAccount is `init_if_needed`), then
  `next_nonce += 1`. Escrow = collateral + open fee + max premium (premium computed with
  `sigma + ceil(sigma * sigma_max_step_bps / 10_000)`), transferred to the vault.
- `execute_*` price rules: `get_price_no_older_than(clock, max_price_age_s, feed_id)` (Full
  verification), then `requested_at < publish_time <= requested_at + max_fill_delay_s`, then
  `conf_e8 * 10_000 <= price_e8 * max_conf_bps`.
- `execute_open` never reverts on business checks after the price checks pass: slippage, size,
  OI cap or utilization failure sets status Rejected with `reject_reason` and refunds escrow.
- Slippage: open long `entry <= acceptable`, open short `entry >= acceptable`;
  close long `exit >= acceptable`, close short `exit <= acceptable`. Mulligan has no slippage check.
- `request_mulligan` requires status Open and `now <= mulligan_until`.
- `mulligan_until = publish_time_of_fill + window.seconds`.
- `liquidate` applies to Open, PendingClose, PendingMulligan. If `now <= mulligan_until` it auto-mulligans.
- `cancel_request` allowed when pending and `now > requested_at + cancel_after_s`; refunds escrow;
  PendingOpen -> Cancelled, PendingClose/PendingMulligan -> Open.

### 3.4 Math (integer, exact; `@mulligan/sdk` must mirror it bit for bit)

All intermediate math in `u128`/`i128`. `ceil_div(a,b) = (a + b - 1) / b`.

```
size_usd       = collateral * leverage_x10 / 10                         (floor)
fee(size,bps)  = ceil_div(size * bps, 10_000)
premium:
  t1 = size_usd * 3_989_423 * sigma_daily_bps * sqrt_day_fraction_1e6
  t2 = ceil_div(t1, 10^11)
  premium = ceil_div(t2 * mulligan_markup_bps, 10^10)
mulligan_cap       = collateral
reserve        = size_usd * max_profit_bps / 10_000 + (mulligan ? mulligan_cap : 0)
pnl (long)     = floor_div(size_usd * (exit - entry), entry)            (toward -inf)
pnl (short)    = floor_div(size_usd * (entry - exit), entry)
pnl capped at  + size_usd * max_profit_bps / 10_000
close payout   = max(0, collateral + pnl - close_fee)
mulligan payout    = pnl < 0 ? max(0, collateral + pnl + min(-pnl, mulligan_cap) - close_fee)
                         : close payout
liquidatable   = collateral + pnl - close_fee <= ceil_div(size_usd * maintenance_bps, 10_000)
price_e8       = normalize(pyth.price, pyth.exponent) to 8 decimals (floor), must be > 0
sqrt_day_fraction_1e6 = floor(sqrt(seconds / 86_400) * 1e6)  (computed by the init script)
LP deposit shares = supply == 0 ? amount : amount * supply / total_assets
LP withdraw amount = shares * total_assets / supply; must keep
  (total_assets - amount) * max_utilization_bps >= reserved * 10_000
Protocol share: of every fee and premium, ceil_div(x * protocol_share_bps, 10_000) goes to
  protocol_fees, the rest to total_assets.
OI check: side_oi + size <= total_assets * max_oi_bps / 10_000
Utilization check: reserved + reserve <= total_assets * max_utilization_bps / 10_000
```

Check value: size $1,000 (1_000_000_000), sigma 331, window 600 s (83_333), markup 18_000
gives premium = 1_980_741 base units, about $1.98.

### 3.5 Errors (Anchor `#[error_code]`, in this order, starting at 6000)

Paused, Unauthorized, InvalidFeed, StalePrice, PriceBeforeRequest, FillTooLate,
ConfidenceTooWide, InvalidStatus, MulliganWindowClosed, MulliganWindowDisabled, LeverageOutOfRange,
CollateralTooSmall, PositionTooLarge, NotLiquidatable, CancelTooEarly, SigmaStepTooLarge,
SigmaBelowFloor, FaucetCooldown, WithdrawExceedsFree, MathOverflow, InvalidNonce,
InvalidParams, InvalidPrice.

### 3.6 Events

PositionRequested{position, owner, kind: u8, requested_at}, PositionOpened{position, owner,
market, side, collateral, size_usd, entry_price, mulligan_premium, mulligan_until},
PositionRejected{position, reason}, PositionClosed{position, exit_price, pnl, payout},
PositionMulliganed{position, exit_price, pnl, refund, payout}, PositionLiquidated{position,
exit_price, pnl, auto_mulligan: bool, refund}, RequestCancelled{position}, SigmaUpdated{market,
sigma_daily_bps}, LpDeposited{owner, amount, shares}, LpWithdrawn{owner, shares, amount}.

### 3.7 Generated TS client (Codama, `@mulligan/sdk`)

`packages/sdk/src/generated/` is produced by `codama run js` from
`program/target/idl/mulligan.json`. Code against Codama's standard names:
`MULLIGAN_PROGRAM_ADDRESS`, `getRequestOpenInstructionAsync` / `getRequestOpenInstruction`,
`fetchPosition`, `fetchMaybePosition`, `decodePosition`, `getPositionDecoder`,
`fetchMarket`, `fetchPool`, `fetchConfig`, `fetchUserAccount`, `PositionStatus`, `Side`,
`isMulliganError`, `getMulliganErrorMessage`. `codama.json` renames the IDL type `MulliganWindowArgs` to
`MulliganWindowParams` in TS (avoids a duplicate export). The coordinator regenerates and
reconciles names during integration.

### 3.8 `@mulligan/sdk` public surface (owner A5; A2, A3 and the init script import it)

```ts
// pricing.ts: exact bigint mirror of 3.4
sizeUsd(collateral, leverageX10): bigint
feeFor(size, bps): bigint
sqrtDayFraction1e6(seconds: number): bigint
mulliganPremium({ size, sigmaDailyBps, sqrtDayFraction1e6, mulliganMarkupBps }): bigint
maxMulliganPremium({ size, sigmaDailyBps, sigmaMaxStepBps, sqrtDayFraction1e6, mulliganMarkupBps }): bigint
pnlFor(side: "long" | "short", size, entryE8, exitE8, maxProfitBps?): bigint
liquidationPriceE8({ side, collateral, size, entryE8, closeFeeBps, maintenanceBps }): bigint
mulliganPayout({ collateral, pnl, mulliganCap, closeFee }): { refund: bigint; payout: bigint }
normalizePriceE8(price: bigint, exponent: number): bigint
quote({ market, config, side, collateral, leverageX10, mulliganWindowIndex, markE8 }): QuoteResponse
// pda.ts: Kit getProgramDerivedAddress with the seeds in 3.1
findConfigPda(), findPoolPda(), findVaultPda(), findLpMintPda(), findTestUsdcMintPda(),
findMintAuthorityPda(), findMarketPda(symbol), findUserPda(owner), findPositionPda(owner, nonce)
// legacy.ts
toLegacyInstruction(kitInstruction): web3.js TransactionInstruction  // for PythSolanaReceiver
// layout.ts
POSITION_OWNER_OFFSET = 8, POSITION_STATUS_OFFSET = 81, statusToByte(status), byteToStatus(b)
// generated/: Codama output, re-exported from the package root
```
Mapping decoded accounts to `@mulligan/schemas` objects is backend work (A2, markets module).
All functions are pure and unit-tested against fixtures shared with the program's Rust tests
(A1 writes `program/tests/fixtures/pricing.json`; A5's tests read that file).

---

## 4. HTTP API (backend, NestJS 12)

Schemas for every request and response live in `packages/schemas/src/api.ts`.
`ApiRoutes` there is the exact route table. Responses are JSON validated with those schemas.
Errors are `ApiError { code, message, details? }` with a proper HTTP status.
POST routes except `/trade/quote` require `Authorization: Bearer <privy access token>`.
Every transaction-building route returns `UnsignedTx`; the client signs and calls `/tx/submit`.

Owner split: A2 serves markets, pool, users, positions, trade, tx, faucet, pool deposit/withdraw,
health. A3 serves price history, feed, leaderboard, stream, webhooks.

### Stream (`GET /stream?channels=price:SOL,positions:<owner>,feed,pool`)

Server-Sent Events. Each message: `event: <type>` and `data: <StreamEvent JSON>` (position and tx events go to `positions:<owner>`) where
`StreamEvent` is the discriminated union in `packages/schemas/src/stream.ts`
(`price | position | feed | pool | tx`). Public data only, no auth. Heartbeat comment every 15 s.

---

## 5. Backend internal contracts (`backend/src/contracts/`)

DI tokens and interfaces both backend agents code against:

| Token | Interface | Implemented by | Used by |
| --- | --- | --- | --- |
| `APP_CONFIG` | `ServerEnv` (from `@mulligan/schemas`) | A2 (ConfigModule, global) | all |
| `SOLANA_CLIENT` | `SolanaClient` | A2 (infra/solana, global) | A2, A3 |
| `REDIS` | `Redis` from `@upstash/redis` | A2 (infra/redis, global) | A2, A3 |
| `CHAIN_READER` | `ChainReader` | A2 (markets module, exported) | A2, A3 |
| `PRICE_FEED` | `PriceFeed` | A3 (price module, global) | A2 (quotes), A3 |
| `STREAM_PUBLISHER` | `StreamPublisher` | A3 (stream module, global) | A2, A3 |
| `TxEventBus` | class in contracts (RxJS subject) | coordinator | A2 emits, A3 listens |

Only one backend replica runs. Fill locks still use Redis (`lock:fill:{position}`, 15 s).

---

## 6. Frontend contract

- Next.js 16.4, App Router, `src/`. Tailwind v4 CSS-first theme in `src/app/globals.css`.
- Components never call `fetch` or touch Solana. They use hooks from `src/features/*/hooks`
  and `src/lib/session` only. Hook names, arguments and return types are fixed by the stub
  files the coordinator created; A5 implements their internals and must keep signatures.
- `NEXT_PUBLIC_DATA_MODE=mock|live`. Mock mode serves realistic simulated data (live price
  ticks, positions, feed) so the UI can be built and screenshotted with no backend. Mock mode
  must keep working after live mode is implemented.
- Env (validated in `src/lib/env.ts`): `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_PRIVY_APP_ID`,
  `NEXT_PUBLIC_DATA_MODE`.

## 7. Quality bar (all agents)

- TypeScript strict, no `any`, no `@ts-ignore`. Rust: no `unwrap()` in program code paths.
- Small files (aim < 300 lines), one responsibility each. No dead code, no TODO placeholders
  left in finished paths.
- Validate every external input with the shared Zod schemas.
- Tests for money paths. Run your own build, lint and tests before you finish.
- No secrets, URLs or tunable numbers hard-coded. Everything comes from env, config JSON or chain.
