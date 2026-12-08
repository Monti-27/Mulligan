<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend/public/brand/mulligan-logo-light.svg">
    <img src="frontend/public/brand/mulligan-logo-dark.svg" alt="Mulligan" width="240">
  </picture>
</h1>

Mulligan is a perpetuals exchange on Solana where you can buy the right to take back a losing trade. Choose a 10-minute or 1-hour window when you open a position. Exercise your mulligan before the window ends and the pool refunds the trading loss, up to the collateral you put in. You still pay the premium and trading fees.

The public exchange runs on **Solana devnet** with test USDC. You can trade SOL, BTC, ETH and DOGE, or supply USDC to the pool that takes the other side.

**Live on devnet:** [https://mulligan.up.railway.app/trade/SOL](https://mulligan.up.railway.app/trade/SOL)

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
