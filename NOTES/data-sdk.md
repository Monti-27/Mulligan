# data + sdk (A5)

Codama client generated (IDL v1)

## @mulligan/sdk (packages/sdk)

- Root `@mulligan/sdk`: SPEC 3.8 surface plus the Codama client (`src/generated`, re-exported).
  - `pricing.ts`: sizeUsd, feeFor, sqrtDayFraction1e6 (exact isqrt), mulliganPremium, maxMulliganPremium,
    pnlFor (floor toward -inf, optional profit cap), maxProfitFor, reserveFor, closePayout,
    mulliganPayout, isLiquidatable, liquidationPriceE8 (the exact boundary: isLiquidatable holds at
    it and not one e8 unit on the safe side), normalizePriceE8 (rejects <= 0 and > u64), quote().
  - `quote()` returns `QuoteResponse` and throws `QuoteInputError` with `code` set to a program
    error name: Paused, LeverageOutOfRange, CollateralTooSmall, PositionTooLarge,
    MulliganWindowDisabled, InvalidPrice. A2: map it to `ApiError { code }` with status 400.
  - `pool-math.ts`: lpSharesForDeposit, lpAmountForWithdraw, withdrawKeepsUtilization,
    splitProtocolShare (clamped like the program), oiAllows, utilizationAllows.
  - `pda.ts`: findConfigPda / Pool / Vault / LpMint / TestUsdcMint / MintAuthority (options),
    findMarketPda(symbol), findUserPda(owner), findPositionPda(owner, nonce). All async, all take
    `{ programAddress? }` (default `MULLIGAN_PROGRAM_ADDRESS` from the IDL). They shadow Codama's
    finders of the same name at the root; Codama's `findUserAccountPda({ owner })` stays exported.
  - `legacy.ts`: toLegacyInstruction (Kit roles -> isSigner / isWritable).
  - `layout.ts`: POSITION_OWNER_OFFSET 8, POSITION_STATUS_OFFSET 81, statusToByte, byteToStatus,
    byteToSide, sideToByte, byteToRejectReason. Use the generated `NO_MULLIGAN` (255).
- `@mulligan/sdk/math`: browser-safe subset (pricing, pool math, layout). No web3.js, no generated
  client. The frontend imports this one.

Regenerate the client after an IDL change:
`cd packages/sdk && pnpm codegen && pnpm build` (config: `packages/sdk/codama.json`).
codama.json renames the IDL type `MulliganWindowArgs` to `MulliganWindowParams` because Codama also
generates `MulliganWindowArgs` as the encoder input of `MulliganWindow` and the two collide (TS2308).

## Frontend data layer (frontend/src/lib, providers, features/*/hooks)

- `NEXT_PUBLIC_DATA_MODE=mock|live`. Live also needs `NEXT_PUBLIC_API_URL` and
  `NEXT_PUBLIC_PRIVY_APP_ID` (env.ts fails fast without them).
- Mock mode never loads Privy. `providers/app-providers.tsx` loads `providers/live-providers.tsx`
  (the only module tree importing Privy) with `lazy(() => import(...))` in live mode only.
- Nothing builds a data source, reads the clock or starts timers during render:
  `DataSourceProvider` hands out `lazyDataSource` (lib/data/lazy-source.ts), MockDataSource
  starts on first call, LiveDataSource opens no EventSource until `subscribe()`.
- `lib/api/api-client.ts`: typed over `ApiRoutes`, validates params/query/body, Zod-parses every
  response, maps error bodies to `ApiError { code, status, details }` (lib/api/api-error.ts),
  attaches `Authorization: Bearer` (Privy `getAccessToken`) on `auth: true` routes.
- `lib/data/live/live-source.ts`: REST reads; writes = build route -> sign -> POST /tx/submit
  (`sign-submit.ts`: embedded signs decoded `message`, sends base58 `signature`; external signs
  decoded `transaction`, sends base64 `signedTransaction`). acceptablePriceE8 comes from the
  freshest streamed mark (younger than config.maxPriceAgeS), else GET /markets.
- `lib/data/live/stream-client.ts`: one EventSource on /stream?channels=<sorted union>,
  coalesces subscribe bursts, reopens when the union changes, exponential backoff 1 s -> 30 s
  after errors, reset on `open`, drops invalid channels and invalid events.
- Session: `use-session.ts` keeps `Session`/`useSession()`; mock = `mock-session.ts`, live =
  `privy-session.ts` provided through `session-context.ts`. Login methods google/email/wallet,
  Solana embedded wallet for users without wallets, Phantom/Solflare via toSolanaWalletConnectors
  (lib/privy/privy-config.ts, chain `solana:devnet`). Active wallet: the embedded wallet if
  linked, else the first connected external wallet the user linked.
- Hooks: names, args and return types unchanged. useUnrealizedPnl uses sdk pnlFor with the
  market's profit cap; useUser also refetches user + pool on `tx` stream events.
  `lib/data/mock/math.ts` deleted; mock quotes come from sdk `quote()`.
- Quote errors reject as `ApiError` with the program error code in both modes. `message` is
  user-facing wording from the sdk ("Minimum collateral is $1.00", "Leverage must be 2x to 20x");
  A2 should pass `QuoteInputError.message` through unchanged. Client-side ApiErrors (network,
  invalid response, no price, sign in) also carry readable messages; raw causes go in `details`.
- Mock settle/cancel update balances and the pool before emitting the position event, so the
  user refetch the event triggers sees fresh numbers. Cancel refunds the full escrow.

## Verification (2026-12-02)

- sdk: `tsc --noEmit` (src and tests) clean, build clean, vitest 166/166: the SPEC check value
  1_980_741, all 83 cases in program/tests/fixtures/pricing.json, 40 cases from an independent
  Python oracle, PDAs vs web3.js findProgramAddressSync and the Codama finders, Position byte
  layout vs the generated encoder, legacy adapter flags for all four roles, quote errors.
- frontend: `tsc --noEmit` clean (whole project), eslint clean on my paths, vitest 28/28
  (api-client success/error mapping, SSE dispatch, union and backoff reconnect with a fake
  EventSource, embedded vs external signing and submit bodies, slippage, lazy-source and
  mock startup).
- backend `tsc` shows no errors involving @mulligan/sdk.

## Not verified

- Live mode end to end (no backend or Privy app here). Privy wiring is checked against the
  installed v3 type definitions only, including SSR of PrivyProvider under cacheComponents.
- That Privy's embedded `signMessage` accepts transaction-message bytes. If it refuses, switch
  embedded wallets to `signTransaction` in `sign-submit.ts` (one branch); the backend already
  accepts `signedTransaction`.
- PDAs against a deployed program (no SBF toolchain).

## Contract notes / requests

- The task text gave the check value as 1_980_727. The SPEC 3.4 formula gives 1_980_741, and A1's
  Rust tests agree. Please put 1_980_741 in SPEC 3.4.
- `MulliganWindowArgs` naming clash (see above). Optional: A1 renames the Rust struct, or SPEC 3.7
  records `MulliganWindowParams`.
- Stream: the client accepts both `data: <StreamEvent>` (SPEC) and a bare payload under
  `event: <type>`. A3 should send the full StreamEvent.
- Cluster is fixed to devnet in lib/privy/privy-config.ts. Add `NEXT_PUBLIC_SOLANA_CHAIN` to
  PublicEnv if that ever needs to change.
