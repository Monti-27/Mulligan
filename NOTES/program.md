# program (A1)

IDL: `program/target/idl/mulligan.json` (built with `--features devnet`, so it includes
`create_test_mint` and `faucet`). Program id `HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz`.

IDL v1 ready

No interface change since v1 (rebuilt in place at the end, byte-identical).

## What's built

- Scaffold: `anchor init mulligan --no-git --package-manager pnpm` (Anchor CLI 1.2.2 built from git
  here, no install errors), moved to `program/`. LiteSVM template kept (dev-deps, `tests/` in the crate).
- `programs/mulligan/src`: `lib.rs` (entrypoints only), `constants.rs`, `errors.rs`, `events.rs`,
  `state/{config,pool,market,user,position}.rs`, `math/{fixed,pricing,pnl,price}.rs`,
  `instructions/{admin,market,sigma,faucet,lp,open,close,mulligan,liquidate,cancel,settle,fees}.rs`
  plus `instructions/shared.rs` (oracle checks, vault transfers, settlement).
  Feature `devnet` gates `create_test_mint` and `faucet`.
- `tests/fixtures/pricing.json`: 83 cases (size, fee, sqrtDayFraction, premium, maxPremium, pnl,
  closePayout, mulliganPayout, liquidation, normalizePrice, lpDeposit, lpWithdraw). Big numbers are strings.
  Generated from an independent Python mirror of SPEC 3.4, asserted by `tests/pricing_fixtures.rs`.
- `programs/mulligan/tests/svm.rs` + `tests/svm/*`: 28 LiteSVM tests (27 without `devnet`), fake
  `PriceUpdateV2` writer (Full or Partial verification, owned by the receiver id from the sdk crate).
- `config/devnet.json` (values from the brief), `scripts/init.ts` + `scripts/init/{cli,schema,chain,steps}.ts`
  (Zod schema, idempotent, Kit + `@mulligan/sdk` Codama client). `package.json` is `@mulligan/program`.

## Commands (user's machine)

Follow the [devnet build, test and deployment instructions](../README.md#full-stack-on-devnet). After the program is deployed, initialize the accounts from the workspace.

```bash
pnpm --filter @mulligan/program init:chain -- \
  --rpc https://api.devnet.solana.com \
  --admin-keypair ~/.config/solana/id.json \
  --rent-payer-keypair <backend gas wallet keypair json> \
  --executor <executor pubkey>             # add --dry-run to preview; --usdc-mint to skip the test mint
```

Env alternatives: `MULLIGAN_RPC_URL`, `MULLIGAN_WS_URL`, `MULLIGAN_ADMIN_KEYPAIR`, `MULLIGAN_RENT_PAYER_KEYPAIR`,
`MULLIGAN_EXECUTOR`, `MULLIGAN_USDC_MINT`, `MULLIGAN_INIT_CONFIG`. The program keypair generated here lives in
`program/target/deploy/` (gitignored); keep it if the id above should stay, otherwise run keys sync.
Host-only (no .so): `cargo test` passes and the SVM tests print `skipped`.

## Verified here

- `cargo check -p mulligan` and `--features devnet`: clean. `cargo clippy -p mulligan --features devnet`: clean.
- `cargo test` (both feature sets): 25 unit + 13 fixture tests pass; SVM tests compile and skip.
  With `MULLIGAN_REQUIRE_SO=1` they fail loudly on the missing `.so`.
- `anchor idl build -o target/idl/mulligan.json -- --features devnet` in place; valid JSON; errors 6000..6022 in SPEC order.
- `tsc --noEmit` on the init script against the current `@mulligan/sdk` build; CLI parsing smoke-run.
- No `unwrap()`/`expect()` in program paths; every source file under 300 lines.

## Not verified (no SBF toolchain here)

SBF build (stack frames, compute units), the LiteSVM tests actually executing, devnet deploy,
and the init script against a live cluster.

## Decisions and contract notes for the coordinator

1. SPEC check value: the 3.4 formula gives premium `1_980_741` (SPEC now says so too). The brief's
   `1_980_727` does not follow from the formula; fixtures and tests use `1_980_741`.
2. Close slippage has no error in 3.5, so `execute_close` does not revert: the position returns to
   `Open`, `reject_reason = 1`, and `PositionRejected{reason: 1}` is emitted. Indexers must read the
   account status (Open vs Rejected) instead of treating that event as terminal.
3. Fill charges are capped by escrow: if sigma moved more than one step or the open fee rose between
   request and fill, fee and premium are capped at what was escrowed (no revert).
4. Close fee charged = `min(close_fee, max(0, equity))`; payouts follow SPEC exactly, `fees_earned`
   and the protocol share book only what was collected.
5. Plain liquidation pays the owner `max(0, collateral + pnl - close_fee)` (the close payout);
   auto-mulligan pays the mulligan payout. Nothing goes to the liquidator.
6. `opened_at` = fill `publish_time`. `liquidate` uses age + confidence checks and requires
   `publish_time >= opened_at` (else `PriceBeforeRequest`).
7. `paused` blocks `request_open` and `lp_deposit` only; fills, closes, mulligans, cancels, withdrawals work.
8. `create_market`/`update_market` reject windows whose `sqrt_day_fraction_1e6` is not
   `isqrt(seconds * 1e12 / 86_400)` (`InvalidParams`). The SDK helper matches.
9. `request_mulligan` on a trade without mulligan fails with `MulliganWindowClosed` (`mulligan_until = 0`).
10. In `execute_*`/`liquidate`, `user_account` is checked by `user_account.owner == position.owner`
    (no seeds), so clients pass `findUserPda(owner)`; `owner_usdc` is any USDC account owned by the owner.
11. The faucet is the only test-USDC mint path, so the init script seeds the pool in one atomic tx:
    `update_config` (faucet amount = shortfall, cooldown 0) -> `faucet` -> `update_config` (restore) -> `lp_deposit`.
    The script never rewrites a live market's `sigma_daily_bps`.
12. Toolchain: `rust-toolchain.toml` pins 1.89.0 (template default). Here rustup cannot download it,
    so commands ran with `RUSTUP_TOOLCHAIN=stable`; `Cargo.lock` was resolved with
    `CARGO_RESOLVER_INCOMPATIBLE_RUST_VERSIONS=fallback` to stay 1.89-compatible.
13. `pnpm --filter @mulligan/program add` updated the root `pnpm-lock.yaml`.
14. The devnet initializer derives the admin's USDC account with the SPL Associated Token Program.
    From `program/`, run `node --import tsx --test tests/init-accounts.test.ts` to check that the
    deposit uses the faucet's destination. A devnet RPC simulation verified the initial deposit
    of 1,000,000 test USDC and restoration of the faucet amount. Rerun `init:chain` to submit it.
