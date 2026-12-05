import { STREAM_PATH, type QuoteRequest, type StreamChannel, type StreamEvent } from "@mulligan/schemas";
import type { ApiClient } from "../../api/api-client";
import { ApiError, CLIENT_ERROR_CODES } from "../../api/api-error";
import type { CloseInput, DataSource, OpenInput, PositionActionInput, Resolution, TxResult, TxSigner } from "../source";
import { signAndSubmit } from "./sign-submit";
import { acceptablePriceE8 } from "./slippage";
import { StreamClient, type EventSourceFactory } from "./stream-client";

/** Owner: A5. Live mode: REST reads, build -> sign -> /tx/submit writes, one SSE stream. */

export interface LiveDataSourceOptions {
  api: ApiClient;
  apiUrl: string;
  createEventSource?: EventSourceFactory;
}

export class LiveDataSource implements DataSource {
  readonly mode = "live" as const;
  private readonly api: ApiClient;
  private readonly stream: StreamClient;
  /** Latest streamed tick per symbol, used to price slippage without an extra request. */
  private readonly marks = new Map<string, { priceE8: bigint; publishTime: number }>();
  /** From the last /markets response; a streamed mark older than this is not trusted. */
  private maxPriceAgeS: number | null = null;

  constructor(options: LiveDataSourceOptions) {
    this.api = options.api;
    const base = options.apiUrl.replace(/\/+$/, "");
    this.stream = new StreamClient({
      url: (channels) => `${base}${STREAM_PATH}?${new URLSearchParams({ channels: channels.join(",") })}`,
      createEventSource: options.createEventSource,
    });
  }

  // ---------- reads ----------

  async getMarkets() {
    const response = await this.api.call("markets");
    this.maxPriceAgeS = response.config.maxPriceAgeS;
    return response;
  }
  getPool() {
    return this.api.call("pool");
  }
  getUser(wallet: string) {
    return this.api.call("user", { params: { wallet } });
  }
  async getPositions(owner: string) {
    return (await this.api.call("positions", { query: { owner } })).positions;
  }
  getPosition(address: string) {
    return this.api.call("position", { params: { address } });
  }
  getHistory(symbol: string, resolution: Resolution) {
    return this.api.call("priceHistory", { params: { symbol }, query: { resolution } });
  }
  async getFeed(limit: number) {
    return (await this.api.call("feed", { query: { limit } })).events;
  }
  async getLeaderboard() {
    return (await this.api.call("leaderboard")).entries;
  }
  quote(request: QuoteRequest) {
    return this.api.call("quote", { body: request });
  }

  // ---------- writes: build (route) -> sign -> POST /tx/submit ----------

  async open(input: OpenInput, signer: TxSigner): Promise<TxResult> {
    const mark = await this.markFor(input.symbol);
    const unsigned = await this.api.call("open", {
      body: {
        wallet: signer.wallet,
        symbol: input.symbol,
        side: input.side,
        collateral: input.collateral,
        leverageX10: input.leverageX10,
        mulliganWindowIndex: input.mulliganWindowIndex,
        acceptablePriceE8: acceptablePriceE8(mark, input.side, "open", input.slippageBps).toString(),
      },
    });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async close(input: CloseInput, signer: TxSigner): Promise<TxResult> {
    const position = await this.getPosition(input.position);
    const mark = await this.markFor(position.symbol);
    const unsigned = await this.api.call("close", {
      body: {
        wallet: signer.wallet,
        position: input.position,
        acceptablePriceE8: acceptablePriceE8(mark, position.side, "close", input.slippageBps).toString(),
      },
    });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async mulligan(input: PositionActionInput, signer: TxSigner): Promise<TxResult> {
    const unsigned = await this.api.call("mulligan", { body: { wallet: signer.wallet, position: input.position } });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async cancel(input: PositionActionInput, signer: TxSigner): Promise<TxResult> {
    const unsigned = await this.api.call("cancel", { body: { wallet: signer.wallet, position: input.position } });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async faucet(signer: TxSigner): Promise<TxResult> {
    const unsigned = await this.api.call("faucet", { body: { wallet: signer.wallet } });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async lpDeposit(amount: string, signer: TxSigner): Promise<TxResult> {
    const unsigned = await this.api.call("lpDeposit", { body: { wallet: signer.wallet, amount } });
    return signAndSubmit(this.api, unsigned, signer);
  }

  async lpWithdraw(shares: string, signer: TxSigner): Promise<TxResult> {
    const unsigned = await this.api.call("lpWithdraw", { body: { wallet: signer.wallet, shares } });
    return signAndSubmit(this.api, unsigned, signer);
  }

  // ---------- stream ----------

  subscribe(channels: StreamChannel[], onEvent: (event: StreamEvent) => void): () => void {
    return this.stream.subscribe(channels, (event) => {
      if (event.type === "price") {
        this.marks.set(event.data.symbol, { priceE8: BigInt(event.data.priceE8), publishTime: event.data.publishTime });
      }
      onEvent(event);
    });
  }

  /** Fresh streamed mark if there is one, else the market's last oracle price from the API. */
  private async markFor(symbol: string): Promise<bigint> {
    const streamed = this.marks.get(symbol);
    const nowS = Math.floor(Date.now() / 1000);
    if (streamed && this.maxPriceAgeS !== null && nowS - streamed.publishTime <= this.maxPriceAgeS) {
      return streamed.priceE8;
    }
    const { markets } = await this.getMarkets();
    const mark = markets.find((m) => m.symbol === symbol)?.markPriceE8;
    if (!mark) throw new ApiError(CLIENT_ERROR_CODES.noPrice, `No ${symbol} price yet, try again in a moment`, 0);
    return BigInt(mark);
  }
}
