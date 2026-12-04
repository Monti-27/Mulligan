import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { Subject, filter, firstValueFrom, map, race, timer, type Observable } from 'rxjs';
import type { Candle, Market, PriceTick, ServerEnv } from '@mulligan/schemas';
import {
  APP_CONFIG,
  CHAIN_READER,
  STREAM_PUBLISHER,
  type ChainReader,
  type OraclePrice,
  type PriceFeed,
  type SignedPriceUpdate,
  type StreamPublisher,
} from '../../contracts/index.js';
import { feedKey } from '../../infra/pyth/hermes-messages.js';
import { HermesService, type FeedUpdate, type PriceStreamHandle } from '../../infra/pyth/hermes.service.js';
import { CandleRepo } from './candle.repo.js';
import { MINUTE_S, applyTick, bucketOf } from './candles.js';
import { toOraclePrice, toSignedUpdate, toTick } from './oracle-price.js';
import { realizedSigmaDailyBps } from './sigma.js';

/** Fallback polling period when the Hermes stream is down (engineering plan: 1 s). */
export const POLL_MS = 1_000;
/** Market discovery retry: doubles from POLL_MS up to this cap until markets exist on chain. */
const MARKET_RETRY_CAP_MS = 30_000;

/** Owner: A3. PRICE_FEED: one Hermes connection, latest price per market, candles, sigma. */
@Injectable()
export class PriceService implements PriceFeed, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PriceService.name);
  private readonly ticks = new Subject<PriceTick>();
  readonly ticks$: Observable<PriceTick> = this.ticks.asObservable();
  private readonly prices = new Map<string, OraclePrice>();
  private readonly feedBySymbol = new Map<string, string>();
  private readonly symbolByFeed = new Map<string, string>();
  private readonly candles = new Map<string, Candle>();
  private stream: PriceStreamHandle | null = null;
  private connecting = false;
  private poller: NodeJS.Timeout | null = null;
  private polling = false;
  private stopped = false;

  constructor(
    private readonly hermes: HermesService,
    private readonly repo: CandleRepo,
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(STREAM_PUBLISHER) private readonly publisher: StreamPublisher,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
  ) {}

  onApplicationBootstrap(): void {
    void this.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    this.stream?.close();
    this.stopPolling();
    await Promise.all([...this.candles].map(([symbol, c]) => this.saveCandle(symbol, c)));
  }

  latest(symbol: string): OraclePrice | null {
    return this.prices.get(symbol) ?? null;
  }

  /** Symbols with a known Pyth feed (markets loaded from chain). */
  hasSymbol(symbol: string): boolean {
    return this.feedBySymbol.has(symbol);
  }

  /** The in-progress (not yet stored) 1-minute candle of a symbol. */
  currentCandle(symbol: string): Candle | null {
    return this.candles.get(symbol) ?? null;
  }

  async realizedSigmaDailyBps(symbol: string): Promise<number | null> {
    const now = Math.floor(Date.now() / 1000);
    const from = bucketOf(now, MINUTE_S) - this.env.SIGMA_WINDOW_MINUTES * MINUTE_S;
    return realizedSigmaDailyBps(await this.repo.closesSince(symbol, from));
  }

  async fetchUpdateAfter(symbol: string, afterUnixS: number, timeoutMs: number): Promise<SignedPriceUpdate | null> {
    const feedId = this.feedBySymbol.get(symbol);
    if (!feedId) return null;
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const known = this.prices.get(symbol);
      // Hermes can only have something newer once a newer tick exists (or ticks are unknown).
      if (!known || known.publishTime > afterUnixS) {
        const update =
          (await this.hermes.firstAfter(feedId, afterUnixS)) ?? (await this.hermes.latestAfter(feedId, afterUnixS));
        const signed = update && this.signed(symbol, update, afterUnixS);
        if (signed) return signed;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) return null;
      await this.waitForTick(symbol, afterUnixS, Math.min(remaining, POLL_MS));
    }
  }

  private signed(symbol: string, update: FeedUpdate, afterUnixS: number): SignedPriceUpdate | null {
    const price = toOraclePrice(symbol, update);
    return price && price.publishTime > afterUnixS ? toSignedUpdate(update, price) : null;
  }

  private waitForTick(symbol: string, afterUnixS: number, ms: number): Promise<unknown> {
    const tick$ = this.ticks$.pipe(filter((t) => t.symbol === symbol && t.publishTime > afterUnixS));
    return firstValueFrom(race(tick$, timer(ms).pipe(map(() => null))));
  }

  private async start(): Promise<void> {
    await this.loadMarkets();
    await this.openStream();
  }

  private async loadMarkets(): Promise<void> {
    for (let delay = POLL_MS; !this.stopped; delay = Math.min(delay * 2, MARKET_RETRY_CAP_MS)) {
      try {
        const markets = await this.chain.listMarkets();
        if (markets.length > 0) return this.setMarkets(markets);
        this.logger.warn('no markets on chain yet; retrying');
      } catch (err) {
        this.logger.warn(`listMarkets failed: ${String(err)}; retrying`);
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  private setMarkets(markets: readonly Market[]): void {
    for (const m of markets) {
      this.feedBySymbol.set(m.symbol, m.feedId);
      this.symbolByFeed.set(feedKey(m.feedId), m.symbol);
    }
    this.logger.log(`pricing ${markets.map((m) => m.symbol).join(', ')}`);
  }

  private async openStream(): Promise<void> {
    if (this.stopped || this.stream || this.connecting || this.feedBySymbol.size === 0) return;
    this.connecting = true;
    try {
      this.stream = await this.hermes.stream([...this.feedBySymbol.values()], (u) => this.onUpdate(u), (reason) => {
        this.logger.warn(`Hermes ${reason}; polling every ${POLL_MS} ms`);
        this.stream = null;
        this.startPolling();
      });
      this.stopPolling();
    } catch (err) {
      this.logger.warn(`Hermes stream unavailable (${String(err)}); polling every ${POLL_MS} ms`);
      this.startPolling();
    } finally {
      this.connecting = false;
    }
  }

  private startPolling(): void {
    if (this.poller || this.stopped) return;
    this.poller = setInterval(() => void this.pollOnce(), POLL_MS);
  }

  private stopPolling(): void {
    if (this.poller) clearInterval(this.poller);
    this.poller = null;
  }

  private async pollOnce(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      for (const update of await this.hermes.latest([...this.feedBySymbol.values()])) this.onUpdate(update);
    } catch (err) {
      this.logger.warn(`Hermes poll failed: ${String(err)}`);
    } finally {
      this.polling = false;
    }
  }

  private onUpdate(update: FeedUpdate): void {
    const symbol = this.symbolByFeed.get(feedKey(update.parsed.id));
    const price = symbol ? toOraclePrice(symbol, update) : null;
    if (!symbol || !price || !isNewer(this.prices.get(symbol), price)) return;
    this.prices.set(symbol, price);
    const tick = toTick(price);
    this.ticks.next(tick);
    this.publisher.publish({ type: 'price', data: tick });
    this.recordCandle(symbol, price);
  }

  private recordCandle(symbol: string, price: OraclePrice): void {
    const current = this.candles.get(symbol);
    const next = applyTick(current, price.publishTime, price.price);
    if (current && current.time !== next.time) {
      void this.saveCandle(symbol, current);
      void this.openStream(); // once a minute, try to leave polling mode
    }
    this.candles.set(symbol, next);
  }

  private async saveCandle(symbol: string, candle: Candle): Promise<void> {
    try {
      await this.repo.upsert(symbol, candle);
    } catch (err) {
      this.logger.error(`candle upsert failed for ${symbol}: ${String(err)}`);
    }
  }
}

/** Drops repeats (polling returns the same update until a new one is published). */
function isNewer(prev: OraclePrice | undefined, next: OraclePrice): boolean {
  if (!prev || next.publishTime > prev.publishTime) return true;
  return next.publishTime === prev.publishTime && (next.priceE8 !== prev.priceE8 || next.confE8 !== prev.confE8);
}
