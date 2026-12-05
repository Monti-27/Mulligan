import type {
  Candle,
  FeedEvent,
  Market,
  Pool,
  Position,
  QuoteRequest,
  QuoteResponse,
  StreamChannel,
  StreamEvent,
  UserSummary,
} from "@mulligan/schemas";
import {
  QuoteInputError,
  closePayout,
  feeFor,
  isLiquidatable,
  liquidationPriceE8,
  lpAmountForWithdraw,
  lpSharesForDeposit,
  oiAllows,
  pnlFor,
  quote,
  reserveFor,
  mulliganPayout,
  utilizationAllows,
  withdrawKeepsUtilization,
} from "@mulligan/sdk/math";
import { findMarketPda, findPoolPda, findPositionPda } from "@mulligan/sdk/pda";
import type { Address } from "@solana/kit";
import { ApiError } from "../../api/api-error";
import type { FeedTick, ReferenceFeed } from "../../market-data/types";
import { sigmaFromMinuteCandles } from "../../market-data/volatility";
import type { CloseInput, DataSource, OpenInput, PositionActionInput, Resolution, TxResult } from "../source";
import { deployment, paperConfig, type DeploymentMarket } from "./deployment";
import { bookOpen, bookSettle, seededPool, withUtilization } from "./ledger";
import type { PaperState, PaperStorage } from "./paper-state";

/**
 * Paper exchange: real prices from a public reference feed, the program's rules and math for
 * fills, mulligan, liquidation and pool accounting, state kept in the browser. Nothing here is
 * invented: parameters come from program/config/devnet.json, prices and volatility from the feed.
 */

export interface PaperDeps {
  /** Reference feed for a market symbol, or null if the market has no paper feed. */
  feedFor(symbol: string): ReferenceFeed | null;
  storage: PaperStorage;
  /** Paper account id (shared with the session). */
  account(): string;
}

type Listener = { channels: Set<string>; onEvent: (event: StreamEvent) => void };

interface LiveMarket {
  meta: DeploymentMarket;
  address: string;
  feed: ReferenceFeed;
  tick: FeedTick | null;
  priceE8: bigint | null;
  sigmaBps: number;
  sigmaUpdatedAt: number;
  waiters: Array<() => void>;
}

const RESOLUTION_S: Record<Resolution, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600 };
const SIGMA_REFRESH_MS = 5 * 60_000;
const HISTORY_TTL_MS = 15_000;
const FIRST_PRICE_TIMEOUT_MS = 8_000;
const SAVE_DEBOUNCE_MS = 300;
const FEED_LIMIT = 100;

const nowS = () => Math.floor(Date.now() / 1000);
const big = (v: string) => BigInt(v);
const toE8 = (price: number) => BigInt(Math.round(price * 1e8));
const PENDING = new Set<Position["status"]>(["pending_open", "pending_close", "pending_mulligan"]);

/** Minimum gap between price events sent to the UI. */
const PRICE_UI_MS = 400;

export class PaperDataSource implements DataSource {
  readonly mode = "paper" as const;
  private ready: Promise<void> | null = null;
  private state!: PaperState;
  private readonly markets = new Map<string, LiveMarket>();
  private readonly listeners = new Set<Listener>();
  private readonly history = new Map<string, { at: number; data: Candle[] }>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor(private readonly deps: PaperDeps) {}

  // ---------- lifecycle ----------

  /** Builds state and opens feeds on first use (browser only, never during render). */
  private start(): Promise<void> {
    return (this.ready ??= this.init());
  }

  private async init() {
    const [poolAddress] = await findPoolPda();
    const account = this.deps.account();
    const stored = this.deps.storage.load();
    this.state = stored && stored.account === account ? stored : this.freshState(account, poolAddress);
    for (const meta of deployment.markets) {
      const feed = this.deps.feedFor(meta.symbol);
      if (!feed) continue;
      const [address] = await findMarketPda(meta.symbol);
      const live: LiveMarket = { meta, address, feed, tick: null, priceE8: null, sigmaBps: meta.sigmaDailyBps, sigmaUpdatedAt: 0, waiters: [] };
      this.markets.set(meta.symbol, live);
      feed.subscribe((tick) => this.onTick(live, tick));
      void this.refreshSigma(live);
      setInterval(() => void this.refreshSigma(live), SIGMA_REFRESH_MS);
    }
  }

  private freshState(account: string, poolAddress: string): PaperState {
    const t = nowS();
    return {
      v: 1,
      account,
      user: {
        wallet: account,
        nextNonce: "0",
        // A new paper account starts with one devnet faucet claim.
        usdcBalance: paperConfig.faucetAmount,
        lpBalance: "0",
        lastFaucetAt: t,
        canFaucetAt: t + paperConfig.faucetCooldownS,
        trades: 0,
        mulligans: 0,
        totalRefunded: "0",
      },
      positions: [],
      pool: seededPool(poolAddress, big(deployment.pool.seedLiquidity), deployment.pool.maxUtilizationBps),
      feed: [],
    };
  }

  /** Forget this browser's paper account (positions, balance, pool). */
  async reset(): Promise<void> {
    await this.start();
    const [poolAddress] = await findPoolPda();
    this.deps.storage.clear();
    this.state = this.freshState(this.deps.account(), poolAddress);
    this.persist();
    this.emit("pool", { type: "pool", data: this.state.pool });
  }

  private persist() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.deps.storage.save(this.state), SAVE_DEBOUNCE_MS);
  }

  // ---------- market data ----------

  private async refreshSigma(live: LiveMarket) {
    try {
      const candles = await live.feed.candles(60, 300);
      live.sigmaBps = sigmaFromMinuteCandles(candles, live.meta.sigmaFloorBps, live.meta.sigmaDailyBps);
      live.sigmaUpdatedAt = nowS();
      const last = candles[candles.length - 1];
      if (!live.priceE8 && last) {
        live.priceE8 = toE8(last.close);
        for (const wake of live.waiters.splice(0)) wake();
      }
    } catch {
      // Keep the last estimate; the next refresh retries.
    }
  }

  private requireMarket(symbol: string): LiveMarket {
    const live = this.markets.get(symbol);
    if (!live) throw new ApiError("UnknownMarket", `No ${symbol} market`, 404);
    return live;
  }

  /** Current mark, waiting briefly for the first tick after a cold start. */
  private async mark(live: LiveMarket): Promise<bigint> {
    if (live.priceE8) return live.priceE8;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, FIRST_PRICE_TIMEOUT_MS);
      live.waiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    if (!live.priceE8) throw new ApiError("PriceUnavailable", `No ${live.meta.symbol} price yet, check your connection`, 503);
    return live.priceE8;
  }

  private sideOi(symbol: string, side: Position["side"]): bigint {
    return this.state.positions
      .filter((p) => p.symbol === symbol && p.side === side && (p.status === "open" || p.status === "pending_close" || p.status === "pending_mulligan"))
      .reduce((sum, p) => sum + big(p.sizeUsd), 0n);
  }

  private marketView(live: LiveMarket): Market {
    const m = live.meta;
    return {
      address: live.address,
      symbol: m.symbol,
      feedId: m.feedId,
      sigmaDailyBps: live.sigmaBps,
      sigmaUpdatedAt: live.sigmaUpdatedAt || nowS(),
      longOi: String(this.sideOi(m.symbol, "long")),
      shortOi: String(this.sideOi(m.symbol, "short")),
      maxOiBps: m.maxOiBps,
      maxPositionUsd: m.maxPositionUsd,
      minCollateral: m.minCollateral,
      minLeverageX10: m.minLeverageX10,
      maxLeverageX10: m.maxLeverageX10,
      maintenanceBps: m.maintenanceBps,
      maxProfitBps: m.maxProfitBps,
      mulliganWindows: m.mulliganWindowsS.map((seconds, index) => ({ index, seconds, enabled: true })),
      markPriceE8: live.priceE8 ? String(live.priceE8) : null,
    };
  }

  // ---------- reads ----------

  async getMarkets() {
    await this.start();
    await Promise.all([...this.markets.values()].map((live) => this.mark(live).catch(() => null)));
    return { config: paperConfig, markets: [...this.markets.values()].map((live) => this.marketView(live)) };
  }

  async getPool(): Promise<Pool> {
    await this.start();
    return { ...this.state.pool };
  }

  async getUser(wallet: string): Promise<UserSummary> {
    await this.start();
    if (wallet !== this.state.account) throw new ApiError("NotFound", "Unknown paper account", 404);
    return { ...this.state.user };
  }

  async getPositions(owner: string) {
    await this.start();
    return this.state.positions.filter((p) => p.owner === owner).sort((a, b) => Number(b.nonce) - Number(a.nonce));
  }

  async getPosition(address: string) {
    await this.start();
    const p = this.state.positions.find((x) => x.address === address);
    if (!p) throw new ApiError("NotFound", "Position not found in this browser's paper account", 404);
    return p;
  }

  async getHistory(symbol: string, resolution: Resolution) {
    await this.start();
    const live = this.requireMarket(symbol);
    const key = `${symbol}:${resolution}`;
    const cached = this.history.get(key);
    if (cached && Date.now() - cached.at < HISTORY_TTL_MS) return { symbol, candles: cached.data };
    const candles = (await live.feed.candles(RESOLUTION_S[resolution])).map((c) => ({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
    }));
    this.history.set(key, { at: Date.now(), data: candles });
    return { symbol, candles };
  }

  /** Paper mode only knows this browser's trades. */
  async getFeed(limit: number): Promise<FeedEvent[]> {
    await this.start();
    return this.state.feed.slice(0, limit);
  }

  /** The leaderboard is built from on-chain mulligans; a paper account has none to rank. */
  async getLeaderboard() {
    await this.start();
    return [];
  }

  async quote(req: QuoteRequest): Promise<QuoteResponse> {
    await this.start();
    const live = this.requireMarket(req.symbol);
    const markE8 = await this.mark(live);
    try {
      return quote({
        market: this.marketView(live),
        config: paperConfig,
        side: req.side,
        collateral: big(req.collateral),
        leverageX10: req.leverageX10,
        mulliganWindowIndex: req.mulliganWindowIndex,
        markE8,
      });
    } catch (error) {
      if (error instanceof QuoteInputError) throw new ApiError(error.code, error.message, 400);
      throw error;
    }
  }

  // ---------- writes ----------

  async open(input: OpenInput): Promise<TxResult> {
    await this.start();
    const q = await this.quote({ ...input });
    if (big(q.totalCost) > big(this.state.user.usdcBalance)) throw new ApiError("InsufficientFunds", "Not enough paper USDC", 400);
    const nonce = this.state.user.nextNonce;
    const [address] = await findPositionPda(this.state.account as Address, BigInt(nonce));
    const mark = big(q.entryPriceEstimateE8);
    const slip = (mark * BigInt(input.slippageBps)) / 10_000n;
    const acceptable = input.side === "long" ? mark + slip : mark - slip;
    const position: Position = {
      address,
      owner: this.state.account,
      market: this.requireMarket(input.symbol).address,
      symbol: input.symbol,
      nonce,
      side: input.side,
      status: "pending_open",
      collateral: input.collateral,
      sizeUsd: q.sizeUsd,
      leverageX10: input.leverageX10,
      entryPriceE8: null,
      openedAt: null,
      mulliganWindowSeconds: q.mulliganWindowSeconds,
      mulliganUntil: null,
      mulliganPremium: q.mulliganPremium,
      mulliganCap: q.mulliganCap,
      requestedAt: nowS(),
      acceptablePriceE8: String(acceptable > 0n ? acceptable : 1n),
      exitPriceE8: null,
      pnl: "0",
      refund: "0",
      feesPaid: q.openFee,
      closedAt: null,
      rejectReason: null,
      liquidationPriceE8: null,
    };
    // Escrow: collateral + open fee + quoted premium leave the balance until the fill.
    this.setUser({ nextNonce: String(Number(nonce) + 1), usdcBalance: String(big(this.state.user.usdcBalance) - big(q.totalCost)) });
    this.upsert(position);
    return { signature: this.paperSig(), position: address };
  }

  async close(input: CloseInput): Promise<TxResult> {
    await this.start();
    return this.requestSettle(input.position, "pending_close");
  }

  async mulligan(input: PositionActionInput): Promise<TxResult> {
    await this.start();
    const p = this.state.positions.find((x) => x.address === input.position);
    if (!p?.mulliganUntil || nowS() >= p.mulliganUntil) throw new ApiError("MulliganExpired", "The mulligan window has closed", 400);
    return this.requestSettle(input.position, "pending_mulligan");
  }

  async cancel(input: PositionActionInput): Promise<TxResult> {
    await this.start();
    const p = this.state.positions.find((x) => x.address === input.position);
    if (p && PENDING.has(p.status)) this.cancelPending(p);
    return { signature: this.paperSig(), position: input.position };
  }

  async faucet(): Promise<TxResult> {
    await this.start();
    const t = nowS();
    if (t < this.state.user.canFaucetAt) throw new ApiError("FaucetCooldown", "Faucet is on cooldown", 429);
    this.setUser({
      usdcBalance: String(big(this.state.user.usdcBalance) + big(paperConfig.faucetAmount)),
      lastFaucetAt: t,
      canFaucetAt: t + paperConfig.faucetCooldownS,
    });
    return { signature: this.paperSig(), position: null };
  }

  async lpDeposit(amount: string): Promise<TxResult> {
    await this.start();
    const value = big(amount);
    if (value <= 0n || value > big(this.state.user.usdcBalance)) throw new ApiError("InsufficientFunds", "Not enough paper USDC", 400);
    const pool = this.state.pool;
    const shares = lpSharesForDeposit({ amount: value, supply: big(pool.lpSupply), totalAssets: big(pool.totalAssets) });
    this.setUser({ usdcBalance: String(big(this.state.user.usdcBalance) - value), lpBalance: String(big(this.state.user.lpBalance) + shares) });
    this.setPool({ totalAssets: String(big(pool.totalAssets) + value), lpSupply: String(big(pool.lpSupply) + shares) });
    return { signature: this.paperSig(), position: null };
  }

  async lpWithdraw(shares: string): Promise<TxResult> {
    await this.start();
    const value = big(shares);
    if (value <= 0n || value > big(this.state.user.lpBalance)) throw new ApiError("InsufficientShares", "Not enough LP shares", 400);
    const pool = this.state.pool;
    const amount = lpAmountForWithdraw({ shares: value, supply: big(pool.lpSupply), totalAssets: big(pool.totalAssets) });
    if (!withdrawKeepsUtilization({ totalAssets: big(pool.totalAssets), amount, reserved: big(pool.reserved), maxUtilizationBps: pool.maxUtilizationBps })) {
      throw new ApiError("Utilization", "That withdrawal would push the pool past its utilization cap", 400);
    }
    this.setUser({ usdcBalance: String(big(this.state.user.usdcBalance) + amount), lpBalance: String(big(this.state.user.lpBalance) - value) });
    this.setPool({ totalAssets: String(big(pool.totalAssets) - amount), lpSupply: String(big(pool.lpSupply) - value) });
    return { signature: this.paperSig(), position: null };
  }

  subscribe(channels: StreamChannel[], onEvent: (event: StreamEvent) => void) {
    void this.start();
    const listener: Listener = { channels: new Set(channels), onEvent };
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // ---------- engine ----------

  private onTick(live: LiveMarket, tick: FeedTick) {
    const priceE8 = toE8(tick.price);
    live.tick = tick;
    live.priceE8 = priceE8;
    for (const wake of live.waiters.splice(0)) wake();
    const half = tick.bid !== null && tick.ask !== null ? toE8((tick.ask - tick.bid) / 2) : priceE8 / 10_000n;
    this.emitPrice(live.meta.symbol, {
      type: "price",
      data: { symbol: live.meta.symbol, priceE8: String(priceE8), confE8: String(half > 0n ? half : 1n), price: tick.price, publishTime: tick.time },
    });
    if (!this.state) return;
    for (const p of this.state.positions) {
      if (p.symbol !== live.meta.symbol) continue;
      if (PENDING.has(p.status)) this.tryFill(live, p, tick.time, priceE8);
      else if (p.status === "open") this.checkLiquidation(live, p, tick.time, priceE8);
    }
  }

  /** Program rule: fill with the first price published after the request, within max_fill_delay. */
  private tryFill(live: LiveMarket, p: Position, publishTime: number, priceE8: bigint) {
    if (p.requestedAt === null || publishTime <= p.requestedAt) return;
    if (publishTime > p.requestedAt + paperConfig.maxFillDelayS) {
      if (publishTime >= p.requestedAt + paperConfig.cancelAfterS) this.cancelPending(p);
      return;
    }
    if (p.status === "pending_open") this.fillOpen(live, p, publishTime, priceE8);
    else this.settle(live, p, priceE8, p.status === "pending_mulligan" ? "mulliganed" : "closed", p.status === "pending_mulligan");
  }

  private fillOpen(live: LiveMarket, p: Position, publishTime: number, priceE8: bigint) {
    const acceptable = big(p.acceptablePriceE8 ?? "0");
    if (p.side === "long" ? priceE8 > acceptable : priceE8 < acceptable) return this.reject(p, "slippage");
    const size = big(p.sizeUsd);
    const collateral = big(p.collateral);
    const pool = this.state.pool;
    if (!oiAllows({ sideOi: this.sideOi(p.symbol, p.side), size, totalAssets: big(pool.totalAssets), maxOiBps: live.meta.maxOiBps })) {
      return this.reject(p, "oi_cap");
    }
    const withMulligan = p.mulliganWindowSeconds !== null;
    const mulliganCap = withMulligan ? collateral : 0n;
    const reserve = reserveFor({ size, maxProfitBps: live.meta.maxProfitBps, mulliganCap });
    if (!utilizationAllows({ reserved: big(pool.reserved), reserve, totalAssets: big(pool.totalAssets), maxUtilizationBps: pool.maxUtilizationBps })) {
      return this.reject(p, "utilization");
    }
    // Premium is re-priced at the fill with the current sigma, capped at what was escrowed.
    const escrowedPremium = big(p.mulliganPremium);
    let premium = 0n;
    if (withMulligan) {
      const window = live.meta.mulliganWindowsS.indexOf(p.mulliganWindowSeconds ?? -1);
      const fresh = quote({
        market: this.marketView(live),
        config: paperConfig,
        side: p.side,
        collateral,
        leverageX10: p.leverageX10,
        mulliganWindowIndex: window,
        markE8: priceE8,
      });
      premium = big(fresh.mulliganPremium) < escrowedPremium ? big(fresh.mulliganPremium) : escrowedPremium;
    }
    const openFee = big(p.feesPaid);
    this.state.pool = bookOpen(pool, paperConfig, { collateral, reserve, openFee, premium });
    this.emit("pool", { type: "pool", data: this.state.pool });
    const leftover = escrowedPremium - premium;
    this.setUser({ trades: this.state.user.trades + 1, usdcBalance: String(big(this.state.user.usdcBalance) + leftover) });
    this.upsert({
      ...p,
      status: "open",
      entryPriceE8: String(priceE8),
      openedAt: publishTime,
      mulliganUntil: withMulligan ? publishTime + (p.mulliganWindowSeconds ?? 0) : null,
      mulliganPremium: String(premium),
      mulliganCap: String(mulliganCap),
      liquidationPriceE8: String(
        liquidationPriceE8({ side: p.side, collateral, size, entryE8: priceE8, closeFeeBps: paperConfig.closeFeeBps, maintenanceBps: live.meta.maintenanceBps }),
      ),
    });
    this.pushFeed("opened", p, p.sizeUsd);
  }

  private checkLiquidation(live: LiveMarket, p: Position, publishTime: number, priceE8: bigint) {
    if (!p.entryPriceE8) return;
    const size = big(p.sizeUsd);
    const pnl = pnlFor(p.side, size, big(p.entryPriceE8), priceE8, live.meta.maxProfitBps);
    const liquidatable = isLiquidatable({ collateral: big(p.collateral), size, pnl, closeFeeBps: paperConfig.closeFeeBps, maintenanceBps: live.meta.maintenanceBps });
    if (!liquidatable) return;
    // Inside the mulligan window a liquidation becomes an automatic mulligan.
    const mulliganActive = p.mulliganUntil !== null && publishTime <= p.mulliganUntil;
    this.settle(live, p, priceE8, mulliganActive ? "mulliganed" : "liquidated", mulliganActive);
  }

  private settle(live: LiveMarket, p: Position, exitE8: bigint, status: "closed" | "mulliganed" | "liquidated", withMulligan: boolean) {
    if (!p.entryPriceE8) return;
    const size = big(p.sizeUsd);
    const collateral = big(p.collateral);
    const mulliganCap = big(p.mulliganCap);
    const pnl = pnlFor(p.side, size, big(p.entryPriceE8), exitE8, live.meta.maxProfitBps);
    const closeFee = feeFor(size, paperConfig.closeFeeBps);
    const { refund, payout } = withMulligan
      ? mulliganPayout({ collateral, pnl, mulliganCap, closeFee })
      : { refund: 0n, payout: closePayout({ collateral, pnl, closeFee }) };
    // The fee actually collected cannot exceed what is left of the position.
    const equity = collateral + pnl + refund;
    const feeCharged = equity <= 0n ? 0n : equity < closeFee ? equity : closeFee;
    const reserve = reserveFor({ size, maxProfitBps: live.meta.maxProfitBps, mulliganCap });
    this.state.pool = bookSettle(this.state.pool, paperConfig, { collateral, reserve, payout, closeFee: feeCharged, refund });
    this.emit("pool", { type: "pool", data: this.state.pool });
    this.setUser({
      usdcBalance: String(big(this.state.user.usdcBalance) + payout),
      mulligans: this.state.user.mulligans + (status === "mulliganed" ? 1 : 0),
      totalRefunded: String(big(this.state.user.totalRefunded) + refund),
    });
    this.upsert({
      ...p,
      status,
      exitPriceE8: String(exitE8),
      pnl: String(pnl),
      refund: String(refund),
      feesPaid: String(big(p.feesPaid) + feeCharged),
      closedAt: nowS(),
    });
    this.pushFeed(status, p, String(status === "mulliganed" ? refund : pnl < 0n ? -pnl : pnl), pnl < 0n && status !== "mulliganed");
  }

  private reject(p: Position, reason: NonNullable<Position["rejectReason"]>) {
    this.refundEscrow(p);
    this.upsert({ ...p, status: "rejected", rejectReason: reason, feesPaid: "0", closedAt: nowS() });
  }

  private cancelPending(p: Position) {
    if (p.status === "pending_open") {
      this.refundEscrow(p);
      this.upsert({ ...p, status: "cancelled", feesPaid: "0", closedAt: nowS() });
    } else {
      // A close or mulligan request that never filled leaves the position open.
      this.upsert({ ...p, status: "open", requestedAt: p.openedAt });
    }
  }

  private refundEscrow(p: Position) {
    const escrow = big(p.collateral) + big(p.feesPaid) + big(p.mulliganPremium);
    this.setUser({ usdcBalance: String(big(this.state.user.usdcBalance) + escrow) });
  }

  private requestSettle(address: string, pending: "pending_close" | "pending_mulligan"): TxResult {
    const p = this.state.positions.find((x) => x.address === address);
    if (!p || p.status !== "open") throw new ApiError("NotOpen", "That position is not open", 400);
    this.upsert({ ...p, status: pending, requestedAt: nowS() });
    return { signature: this.paperSig(), position: address };
  }

  // ---------- state + events ----------

  private paperSig() {
    this.seq += 1;
    return `paper-${Date.now().toString(36)}-${this.seq}`;
  }

  private setUser(patch: Partial<UserSummary>) {
    this.state.user = { ...this.state.user, ...patch };
    this.persist();
  }

  private setPool(patch: Partial<Pool>) {
    this.state.pool = withUtilization({ ...this.state.pool, ...patch });
    this.persist();
    this.emit("pool", { type: "pool", data: this.state.pool });
  }

  private upsert(p: Position) {
    const rest = this.state.positions.filter((x) => x.address !== p.address);
    this.state.positions = [p, ...rest];
    this.persist();
    this.emit(`positions:${p.owner}`, { type: "position", data: p });
  }

  private pushFeed(kind: FeedEvent["kind"], p: Position, amount: string, negative = false) {
    const event: FeedEvent = {
      id: `paper-${p.address}-${kind}`,
      kind,
      owner: p.owner,
      position: p.address,
      symbol: p.symbol,
      side: p.side,
      amount: negative ? `-${amount}` : amount,
      txSignature: null,
      createdAt: nowS(),
    };
    this.state.feed = [event, ...this.state.feed.filter((e) => e.id !== event.id)].slice(0, FEED_LIMIT);
    this.persist();
    this.emit("feed", { type: "feed", data: event });
  }

  /**
   * The feed can tick many times a second. Fills and liquidations above run on every tick, but
   * the UI only needs the latest price a few times a second, so price events are coalesced.
   */
  private readonly priceUi = new Map<string, { last: number; pending: StreamEvent | null; timer: ReturnType<typeof setTimeout> | null }>();

  private emitPrice(symbol: string, event: StreamEvent) {
    const channel = `price:${symbol}`;
    const slot = this.priceUi.get(symbol) ?? { last: 0, pending: null, timer: null };
    this.priceUi.set(symbol, slot);
    const now = Date.now();
    if (now - slot.last >= PRICE_UI_MS && !slot.timer) {
      slot.last = now;
      this.emit(channel, event);
      return;
    }
    slot.pending = event;
    slot.timer ??= setTimeout(
      () => {
        slot.timer = null;
        slot.last = Date.now();
        if (slot.pending) this.emit(channel, slot.pending);
        slot.pending = null;
      },
      Math.max(0, PRICE_UI_MS - (now - slot.last)),
    );
  }

  private emit(channel: string, event: StreamEvent) {
    for (const l of this.listeners) if (l.channels.has(channel)) l.onEvent(event);
  }
}
