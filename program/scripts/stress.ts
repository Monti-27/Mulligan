/**
 * Pool stress test. Replays 91 days of real SOL 1-minute candles against the pool with the
 * program's own math (@mulligan/sdk) and the parameters in config/devnet.json, with the book
 * kept at the open-interest cap the whole time and every trade carrying a mulligan.
 *
 * Run: pnpm --filter @mulligan/program stress
 * Candles are downloaded once from Binance's public data API and cached in program/.cache.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { feeFor, mulliganPayout, mulliganPremium, pnlFor, splitProtocolShare, sqrtDayFraction1e6 } from "@mulligan/sdk";

import { deployConfigSchema } from "./init/schema.js";

const here = dirname(fileURLToPath(import.meta.url));
const deploy = deployConfigSchema.parse(JSON.parse(readFileSync(resolve(here, "../config/devnet.json"), "utf8")));
const market = deploy.markets.find((m) => m.symbol === "SOL");
if (!market) throw new Error("SOL market missing from config/devnet.json");

const START_S = Date.UTC(2026, 8, 1) / 1000;
const END_S = Date.UTC(2026, 11, 1) / 1000;
const MINUTE = 60;
const DAY_MINUTES = 1440;
const LEVERAGE_X10 = 100n;
const USDC = 1_000_000n;

interface Candle {
  time: number;
  high: number;
  low: number;
  close: number;
}

async function loadCandles(): Promise<Candle[]> {
  const file = resolve(here, "../.cache/solusdt-1m-2026-09-01_2026-11-30.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Candle[];
  const out: Candle[] = [];
  for (let from = START_S; from < END_S; from += 1000 * MINUTE) {
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=SOLUSDT&interval=1m&limit=1000&startTime=${from * 1000}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Binance returned ${response.status}`);
    const rows = (await response.json()) as [number, string, string, string, string][];
    for (const [openMs, , high, low, close] of rows) {
      const time = openMs / 1000;
      if (time < END_S) out.push({ time, high: Number(high), low: Number(low), close: Number(close) });
    }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out));
  return out;
}

/**
 * The on-chain sigma path: each minute the keeper moves sigma toward the realized daily
 * volatility of the last 24 hours, never below the floor and never by more than one step.
 */
function sigmaPath(candles: readonly Candle[]): number[] {
  const returns = candles.map((c, i) => (i === 0 ? 0 : Math.log(c.close / (candles[i - 1] as Candle).close)));
  const path: number[] = [];
  let sigma = market!.sigmaDailyBps;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < candles.length; i++) {
    const r = returns[i] as number;
    sum += r;
    sumSq += r * r;
    if (i >= DAY_MINUTES) {
      const old = returns[i - DAY_MINUTES] as number;
      sum -= old;
      sumSq -= old * old;
      const n = DAY_MINUTES;
      const variance = Math.max(0, (sumSq - (sum * sum) / n) / (n - 1));
      const realized = Math.round(Math.sqrt(variance) * Math.sqrt(DAY_MINUTES) * 10_000);
      const step = Math.ceil((sigma * market!.sigmaMaxStepBps) / 10_000);
      const target = Math.max(market!.sigmaFloorBps, realized);
      sigma = Math.max(sigma - step, Math.min(sigma + step, target));
    }
    path.push(sigma);
  }
  return path;
}

type Trader = "holds" | "oracle";
type Book = "balanced" | "long" | "short";

interface Result {
  windowS: number;
  trader: Trader;
  book: Book;
  trades: number;
  premiums: bigint;
  fees: bigint;
  refunds: bigint;
  profitsPaid: bigint;
  net: bigint;
  worstDrawdown: bigint;
  worstDay: bigint;
  losingDays: number;
  days: number;
  minAssets: bigint;
}

const e8 = (price: number): bigint => BigInt(Math.round(price * 1e8));

function run(candles: readonly Candle[], sigmas: readonly number[], windowS: number, trader: Trader, book: Book): Result {
  const windowMinutes = windowS / MINUTE;
  const seed = deploy.pool.seedLiquidity;
  // The book sits at the open-interest cap on every side it trades: a new slice each minute.
  const oiCap = (seed * BigInt(market!.maxOiBps)) / 10_000n;
  const size = oiCap / BigInt(windowMinutes);
  const collateral = (size * 10n) / LEVERAGE_X10;
  const sqrt = sqrtDayFraction1e6(windowS);
  const sides = book === "balanced" ? (["long", "short"] as const) : ([book] as const);
  const settle = new Array<bigint>(candles.length).fill(0n);
  const result: Result = {
    windowS, trader, book, trades: 0, premiums: 0n, fees: 0n, refunds: 0n, profitsPaid: 0n, net: 0n,
    worstDrawdown: 0n, worstDay: 0n, losingDays: 0, days: 0, minAssets: seed,
  };

  for (let t = DAY_MINUTES; t + windowMinutes < candles.length; t++) {
    const entry = e8((candles[t] as Candle).close);
    const premium = mulliganPremium({
      size, sigmaDailyBps: sigmas[t] as number, sqrtDayFraction1e6: sqrt, mulliganMarkupBps: deploy.config.mulliganMarkupBps,
    });
    const openFee = feeFor(size, deploy.config.openFeeBps);
    const closeFee = feeFor(size, deploy.config.closeFeeBps);
    let high = -Infinity;
    let low = Infinity;
    for (let k = t + 1; k <= t + windowMinutes; k++) {
      const c = candles[k] as Candle;
      if (c.high > high) high = c.high;
      if (c.low < low) low = c.low;
    }
    const last = e8((candles[t + windowMinutes] as Candle).close);
    for (const side of sides) {
      // "holds" exits at the end of the window. "oracle" knows the future and exits at the best
      // price of the window for its side; if that is still a loss it takes the mulligan.
      const exit = trader === "holds" ? last : e8(side === "long" ? high : low);
      const pnl = pnlFor(side, size, entry, exit, market!.maxProfitBps);
      const { refund } = mulliganPayout({ collateral, pnl, mulliganCap: collateral, closeFee });
      const income = splitProtocolShare(premium, deploy.config.protocolShareBps).pool
        + splitProtocolShare(openFee, deploy.config.protocolShareBps).pool
        + splitProtocolShare(closeFee, deploy.config.protocolShareBps).pool;
      // The pool is the counterparty: it gains the trader's loss, pays the trader's profit, pays the refund.
      const delta = income - pnl - refund;
      settle[t + windowMinutes] = (settle[t + windowMinutes] as bigint) + delta;
      result.trades += 1;
      result.premiums += premium;
      result.fees += openFee + closeFee;
      result.refunds += refund;
      if (pnl > 0n) result.profitsPaid += pnl;
    }
  }

  let assets = seed;
  let peak = seed;
  let day = 0n;
  for (let i = 0; i < candles.length; i++) {
    assets += settle[i] as bigint;
    day += settle[i] as bigint;
    if (assets > peak) peak = assets;
    if (peak - assets > result.worstDrawdown) result.worstDrawdown = peak - assets;
    if (assets < result.minAssets) result.minAssets = assets;
    if ((i + 1) % DAY_MINUTES === 0 && i >= DAY_MINUTES) {
      result.days += 1;
      if (day < 0n) result.losingDays += 1;
      if (day < result.worstDay) result.worstDay = day;
      day = 0n;
    }
  }
  result.net = assets - seed;
  return result;
}

const usd = (units: bigint): string => {
  const whole = Number(units / USDC);
  return `${units < 0n ? "−" : ""}$${Math.abs(whole).toLocaleString("en-US")}`;
};
const pct = (units: bigint, of: bigint): string => `${((Number(units) / Number(of)) * 100).toFixed(2)}%`;

async function main(): Promise<void> {
  const candles = await loadCandles();
  const sigmas = sigmaPath(candles);
  const seed = deploy.pool.seedLiquidity;
  console.log(`${candles.length} candles, ${new Date(START_S * 1000).toISOString().slice(0, 10)} to ${new Date((END_S - 1) * 1000).toISOString().slice(0, 10)}`);
  const lowest = candles.reduce((m, c) => Math.min(m, c.low), Infinity);
  const highest = candles.reduce((m, c) => Math.max(m, c.high), -Infinity);
  const sigmaMin = sigmas.reduce((m, v) => Math.min(m, v), Infinity);
  const sigmaMax = sigmas.reduce((m, v) => Math.max(m, v), -Infinity);
  console.log(`price range $${lowest} to $${highest}`);
  console.log(`sigma path ${sigmaMin} to ${sigmaMax} bps, pool seed ${usd(seed)}\n`);
  console.log("| Window | Trader | Book | Trades | Premiums | Fees | Refunds paid | Profits paid | Pool result | Return | Worst drawdown | Worst day | Losing days |");
  console.log("| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const windowS of market!.mulliganWindowsS) {
    for (const trader of ["holds", "oracle"] as const) {
      for (const book of ["balanced", "long", "short"] as const) {
        const r = run(candles, sigmas, windowS, trader, book);
        console.log(
          `| ${windowS / 60} min | ${trader} | ${book} | ${r.trades.toLocaleString("en-US")} | ${usd(r.premiums)} | ${usd(r.fees)} | ${usd(r.refunds)} | ${usd(r.profitsPaid)} | ${usd(r.net)} | ${pct(r.net, seed)} | ${usd(r.worstDrawdown)} (${pct(r.worstDrawdown, seed)}) | ${usd(r.worstDay)} | ${r.losingDays} of ${r.days} |`,
        );
      }
    }
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
