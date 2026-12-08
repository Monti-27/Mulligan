<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/mulligan-logo-light.svg">
    <img src="frontend/public/brand/mulligan-logo-dark.svg" alt="Mulligan" width="240">
  </picture>
</h1>

Mulligan is a perpetuals exchange on Solana where you can buy the right to take back a losing trade. Choose a 10-minute or 1-hour window when you open a position. Exercise your mulligan before the window ends and the pool refunds the trading loss, up to the collateral you put in. You still pay the premium and trading fees.

The public exchange runs on **Solana devnet** with test USDC. You can trade SOL, BTC, ETH and DOGE, or supply USDC to the pool that takes the other side.

**Live on devnet:** [https://mulligan.up.railway.app/](https://mulligan.up.railway.app/)

| Deployment | Details |
| --- | --- |
| Program ID | [`HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz`](https://explorer.solana.com/address/HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz?cluster=devnet) |
| Pool account | [`DGePK6md…Q1SJ52LK`](https://explorer.solana.com/address/DGePK6md6DKFoVRUmpXk6hg4pU3BcSHWL9kTQ1SJ52LK?cluster=devnet) · [View pool](https://mulligan.up.railway.app/pool) |
| Public API | [Markets](https://api-production-d127478d.up.railway.app/markets) · [Pool balances](https://api-production-d127478d.up.railway.app/pool) |
| Network | Solana devnet · test USDC |

## What a mulligan buys you

Suppose you open a **$1,000 SOL long** with $200 of collateral at 5× leverage. Four minutes later, SOL is down 2%. At that fill price, the position has lost $20.

| | Close normally | Exercise a 10-minute mulligan |
| --- | ---: | ---: |
| Trading loss | −$20.00 | −$20.00 |
| Refund from the pool | $0.00 | +$20.00 |
| Open and close fees | −$1.20 | −$1.20 |
| Upfront premium | $0.00 | −$1.98 |
| **Net change to your balance** | **−$21.20** | **−$3.18** |

The $1.98 premium is an example quote at 3.31% daily volatility. The quote changes with position size, volatility and window length. Each trading fee is 0.06% of position size in this example. If you let the window expire, the trade stays open and the premium stays paid. If the position is liquidated while the window is open, the program applies the refund automatically. [Pricing and settlement formulas](SPEC.md)

**Where the refund comes from.** Liquidity providers deposit USDC and receive shares in a common vault. The pool earns its share of fees and premiums, pays profitable traders, and covers mulligan refunds. A share’s value rises or falls with pool assets. The program reserves funds as positions open and checks the remaining reserves before allowing a withdrawal. [Pool accounting](program/programs/mulligan/src/instructions/lp.rs)

## Architecture

```mermaid
flowchart TB
    web["Trading terminal · Next.js"]
    subgraph backend["NestJS backend"]
        api["API and transaction relayer"]
        workers["Executor and keeper"]
        indexer["Indexer"]
    end
    chain["Solana devnet · Mulligan program and USDC vault"]
    oracle["Pyth Hermes"]
    redis[("Redis")]
    db[("Postgres")]

    web -->|Signed trade request| api
    api -->|Sponsor and submit| chain
    api <-->|Pending transactions and rate limits| redis
    oracle -->|Signed price updates| workers
    workers -->|Fill requests and liquidate positions| chain
    chain -->|Account changes via Helius| indexer
    indexer -->|Positions, refunds and pool snapshots| db
    db -->|History and leaderboard| api
    api -->|Queries and live updates| web
```

**Why a fill takes two transactions.** Your wallet signs a request with the terms of the trade. The relayer pays the network fee and submits it. The executor then submits a verified Pyth price published *after* the request. The program checks the feed, timestamp and confidence interval before settling. On an open or ordinary close, it also enforces your slippage limit. The protection clock starts at the opening fill. [Open and fill instructions](program/programs/mulligan/src/instructions/open.rs)

**What the database is for.** Positions, LP shares and USDC transfers settle on Solana. When Helius reports a transaction, the indexer rereads the affected accounts and saves their history in Postgres. The public leaderboard groups indexed positions by wallet and ranks traders by the total amount refunded, including refunds at liquidation. Opening a trade alone doesn’t put a wallet on the board. [Indexer](backend/src/modules/indexer/indexer.service.ts) · [Leaderboard query](backend/src/db/queries/leaderboard.ts)

## Run locally

### Paper trading

Use Node.js 24 LTS. The startup script uses pnpm if installed and falls back to the repo’s pinned version (`10.28.0`) through npx. Run these commands in a terminal.

```bash
git clone https://github.com/Monti-27/Mulligan.git
cd Mulligan
./run-mock.sh
```

Open the local terminal and select **Start paper trading**. Your browser starts with 1,000 paper USDC. Try a SOL long, select **10 min** under loss protection, then open the position and watch its protection window. Coinbase supplies public SOL market data. The simulator uses the shared pricing math and saves positions and balances in browser storage. You can run it without a wallet, backend or API keys. [Local trading terminal](http://localhost:3000/trade/SOL)

### Run the API and frontend against devnet

This path is for operators who have the gas wallet and executor configured for their program deployment. To place a test trade on the shared deployment, sign in to the public terminal and select **Get test USDC**.

From the repository root, install the dependencies, build the shared packages and create the two environment files. Keep any existing local configuration.

```bash
pnpm install --frozen-lockfile
pnpm --filter @mulligan/schemas build
pnpm --filter @mulligan/sdk build
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env.local
```

| Service | Local configuration |
| --- | --- |
| Solana | In `backend/.env`, set the program ID, Helius devnet RPC and WebSocket URLs, and the funded gas-wallet and executor keys for that deployment. |
| Prices | Set the Pyth Hermes URL and an API key with access to the feeds for your markets. |
| Authentication | Set the Privy app ID, app secret and JWT verification key on the backend. Allow `http://localhost:3000` in the Privy app. Only the app ID goes in the frontend. |
| Storage | Set `DATABASE_URL` to a development Postgres database and supply the Upstash Redis REST URL and token. Migrations run against that database. |
| Events | Configure a Helius raw-transaction webhook for the program address. Point it at a publicly reachable HTTPS URL forwarding to `/webhooks/helius` on port 4000. Set the webhook auth header to the same value as `HELIUS_WEBHOOK_SECRET`. |

The [backend environment template](backend/.env.example) lists the exact variable names. For a new program deployment, the [chain initialization script](program/scripts/init.ts) sets up the test mint, pool and markets using the [devnet parameters](program/config/devnet.json). The existing deployment already has these accounts.

In one terminal, migrate the database and start the backend. The executor, keeper and indexer start in the same process.

```bash
cd backend
node --env-file=.env node_modules/drizzle-kit/bin.cjs migrate
pnpm build
pnpm start:prod
```

In `frontend/.env.local`, set `NEXT_PUBLIC_DATA_MODE=live`, `NEXT_PUBLIC_API_URL=http://localhost:4000` and `NEXT_PUBLIC_PRIVY_APP_ID` to your Privy app ID. Start the frontend from the repo root in a second terminal.

```bash
pnpm --filter frontend dev
```

Open the terminal at the same local URL as paper mode. If prices or fills stall, inspect the JSON returned by `/health`. It reports RPC connectivity, Redis, oracle freshness, gas balance and executor lag. A degraded service still returns HTTP 200. [Local health checks](http://localhost:4000/health) · [Local market list](http://localhost:4000/markets)

## Find your way around the repo

| Path | What it owns |
| --- | --- |
| [program/](program/) | The Anchor program, its accounts and the instructions that move USDC. |
| [packages/sdk/](packages/sdk/) | Trade math, premium quotes, account addresses and the generated TypeScript client. |
| [packages/schemas/](packages/schemas/) | The request, response and event formats shared by the API and terminal. |
| [backend/](backend/src/modules/) | Transaction sponsorship, oracle execution, liquidation checks and event indexing. |
| [frontend/](frontend/src/) | The terminal, pool, leaderboard, and the paper and devnet data sources. |
| [SPEC.md](SPEC.md) | Account layouts, position transitions, rounding rules and worked pricing values. |

## Run the tests

After installing dependencies and building the two shared packages, run the TypeScript suites from the repo root.

```bash
pnpm --filter @mulligan/sdk test
pnpm --filter backend test
pnpm --filter frontend exec vitest run
```

The backend suite skips its Postgres integration tests unless you set `TEST_DATABASE_URL` to a migrated, disposable database. Those tests truncate tables. Set `HERMES_LIVE_URL` to include the live oracle checks.

For the Rust math and pricing fixtures, use the [pinned Rust toolchain](program/rust-toolchain.toml).

```bash
cd program
cargo test --locked --features devnet --lib --test pricing_fixtures
```

To exercise the compiled program in LiteSVM, run these commands from `program/` with the Solana SBF build tools installed. Setting `MULLIGAN_REQUIRE_SO=1` makes a missing binary fail the run.

```bash
cargo-build-sbf --arch v3 --tools-version v1.57 --manifest-path programs/mulligan/Cargo.toml --features devnet -- --locked
MULLIGAN_REQUIRE_SO=1 cargo test --locked --features devnet --test svm
```

## Pool stress test

Can the pool pay what it promises? This test replays 91 days of real SOL one-minute candles (1 September to 30 November 2026, 131,040 candles, price between $64.87 and $124.95) against the pool, using the program's own pricing math from the SDK and the [devnet parameters](program/config/devnet.json).

The setup is deliberately hostile to the pool:

- **The book is full the whole time.** A new position opens every minute so that open interest sits at the cap on every side being traded, for all 91 days.
- **Every trade buys a mulligan**, at 10× leverage.
- **Two kinds of trader.** A *hold* trader exits when the window ends: a loss is refunded, a profit is paid. An *oracle* trader knows the future and exits at the single best price inside the window, using each candle's high and low. Nobody can trade like the oracle; it is the upper bound on what the pool can owe.
- **Three books.** Balanced longs and shorts, all longs, and all shorts.
- **Volatility is priced the way the keeper does it**: realized over the last 24 hours, floored, and limited to one step a minute. Over the period it moved between 2.50% and 6.81% a day.

The pool starts with 1,000,000 USDC and keeps 75% of premiums and fees. The other 25% is the protocol share and is not counted as pool income.

| Window | Trader | Book | Pool result per $1,000 traded | Worst drawdown | Worst day | Losing days |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 10 min | Hold | Balanced | +$1.45 | 1.59% of pool | none | 0 of 90 |
| 10 min | Hold | All long | +$1.46 | 1.63% | none | 0 of 90 |
| 10 min | Hold | All short | +$1.44 | 1.01% | none | 0 of 90 |
| 10 min | Oracle | Balanced | +$0.55 | 6.61% | −$23,142 | 4 of 90 |
| 10 min | Oracle | All long | +$0.57 | 2.52% | −$12,449 | 8 of 90 |
| 10 min | Oracle | All short | +$0.54 | 4.99% | −$34,014 | 7 of 90 |
| 1 hour | Hold | Balanced | +$2.29 | 1.34% | none | 0 of 90 |
| 1 hour | Hold | All long | +$2.35 | 1.39% | −$5,831 | 1 of 90 |
| 1 hour | Hold | All short | +$2.22 | 1.25% | −$2,294 | 3 of 90 |
| 1 hour | Oracle | Balanced | −$0.15 | 18.00% | −$27,440 | 52 of 90 |
| 1 hour | Oracle | All long | −$0.02 | 7.12% | −$21,924 | 43 of 90 |
| 1 hour | Oracle | All short | −$0.28 | 17.35% | −$30,588 | 53 of 90 |

**What it shows.**

- **Against traders without foresight the pool did not have a losing day on the 10-minute window**, on any book, and its worst peak-to-trough drawdown was 1.63% of the pool.
- **Against the oracle on the 10-minute window the pool still came out ahead**, with a worst drawdown of 6.61%.
- **The one-hour window is the thin one.** A trader with perfect foresight, filling the book to the cap for three months, takes 16.5% of the pool in the worst case, with an 18% drawdown. The pool stays solvent throughout. Premiums alone cover the oracle's winnings in that case ($5.19M collected against $5.03M paid); the pool's loss comes from the 25% protocol share.
- **The one-sided books behave like the balanced one.** The period includes a fall from about $125 to $65, and an all-long book through it was still positive for hold traders.

**What it does not show.** Results per $1,000 are not a yield forecast: the test assumes the book is full every minute, which is far more volume than a real pool would see, and that is why fees are a large part of the income. Binance spot candles stand in for the Pyth prices the program settles on, and positions fill at candle closes. Position size comes from the starting pool and does not compound. The first day only warms up the volatility estimate, so 90 days are traded. Liquidations inside the window are not modelled separately, because a protected position that is liquidated in its window is refunded the same way.

**Run it yourself.** The script downloads the candles from Binance's public data API on first run and prints the full table, including premiums, fees, refunds and profits paid for each case. [Stress script](program/scripts/stress.ts)

```bash
pnpm --filter @mulligan/program stress
```

## Verified on devnet

Every number in this section comes from confirmed devnet transactions. Open any link and compare the token balance changes and program logs with the table.

**One trade, start to finish.** On 8 December 2026 the wallet [`52aJZ9Cm…Z6Ej1Gq`](https://explorer.solana.com/address/52aJZ9CmjMzsTdECEYZyqUWXCVBB8LtgLa37sZ6Ej1Gq?cluster=devnet) opened a $9,600 SOL long with $800 of collateral and a 10-minute mulligan. Eighty seconds after the fill, with the price slightly lower, it exercised the mulligan and the pool refunded the loss.

| Step | Time (UTC) | Instruction | Signed by | What happened on chain | Transaction |
| --- | --- | --- | --- | --- | --- |
| 1 | 13:50:04 | `request_open` | Trader, relayer pays the fee | $832.47 moves from the trader to the vault as escrow: $800.00 collateral, $5.76 open fee and room for the highest premium the quote could reach. | [`3Xopw6wc…dDd3WTKc`](https://explorer.solana.com/tx/3Xopw6wc9p3erYqbSKNmhduFqfZGb9JHLTs7KknPN6AUbMotjiCqwhCuGZ9xA6gaaKaV4b6tcHjzvh9dhDd3WTKc?cluster=devnet) |
| 2 | 13:50:09 | `execute_open` | Executor | A Pyth price published after the request is posted and verified. The position fills at $59.9795, the premium is set at $21.37 and the unused $5.34 of escrow returns to the trader. The 10-minute window starts. | [`4bM8ByWn…BMFFWGdes`](https://explorer.solana.com/tx/4bM8ByWnco9NU8mV52bEZ9ZkQRatDJDsbNkiSeXFo39K23TW7DUurPg79jT265ajvtFQWzaCbWVqaebBMFFWGdes?cluster=devnet) |
| 3 | 13:51:29 | `request_mulligan` | Trader, relayer pays the fee | The trader asks to take the trade back. No funds move yet. | [`EuxZ1W5H…5QLvpwd4`](https://explorer.solana.com/tx/EuxZ1W5HUV5twnPYGp1rGw5bahwTTSYrgQLWY2mUbygNsrdeNU1jmvCD3aen9BRBS8Ygp4GmfLaYQpC5QLvpwd4?cluster=devnet) |
| 4 | 13:51:31 | `execute_mulligan` | Executor | A fresh Pyth price settles the trade at $59.9578. The loss is $3.479999 and the pool refunds $3.479999. The vault pays the trader $794.24. | [`5grhwhz2…kcVqt82M`](https://explorer.solana.com/tx/5grhwhz23sL9ooymPJpLL2FjRtitFxQu7ZaAkTW1NEJPveUEJh5EdtEY5maVLZ92YcUrjP2mb1CAGJwrkcVqt82M?cluster=devnet) |
| 5 | 13:52:11 | `close_settled` | Executor | The settled position account is closed and its rent returns to the relayer. | [`FYQjTiT5…SMzJUvrL`](https://explorer.solana.com/tx/FYQjTiT5FKTi4jW7ggQBVStWJ7DbHg1UfxDu2zyXdAW5e4NHVXoK2aVwTowbXgwMYG7N1FazHjH9NtDSMzJUvrL?cluster=devnet) |

**The arithmetic.** The payout follows the settlement rule in [SPEC.md](SPEC.md): collateral plus P&L plus refund, less the close fee.

| | USDC |
| --- | ---: |
| Collateral | 800.000000 |
| Trading loss at the exit price | −3.479999 |
| Refund from the pool | +3.479999 |
| Close fee, 0.06% of $9,600 | −5.760000 |
| **Paid to the trader in step 4** | **794.240000** |

Across the three transfers the trader's balance changed by −$832.47 + $5.34 + $794.24 = **−$32.89**. That is the $21.37 premium plus $11.52 of open and close fees, and nothing else: the trading loss is gone. This was a small loss on a large position, so the premium cost more than the refund returned. Protection pays for itself when the loss inside the window is larger than the premium.

**Check it yourself.** In the Explorer, the token balance changes of steps 1, 2 and 4 show the three transfers. The program logs of steps 2 and 4 carry the `PositionOpened` and `PositionMulliganed` events with the entry price, premium, exit price, P&L, refund and payout. Steps 2 and 4 also show the Pyth receiver verifying the price update in the same transaction.

**Everything else that has settled.** The public activity feed returns the transaction signature of every open, close, mulligan and liquidation the indexer has recorded, and the pool endpoint returns the running totals read from the pool account. When this section was written the pool had collected $31.08 in premiums and $18.53 in fees and had paid $3.68 in refunds. [Activity feed](https://api-production-d127478d.up.railway.app/feed?limit=100) · [Pool totals](https://api-production-d127478d.up.railway.app/pool) · [Leaderboard](https://mulligan.up.railway.app/leaderboard)
