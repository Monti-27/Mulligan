import { Inject, Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { type Address, address } from '@solana/kit';
import type {
  Market,
  Pool,
  Position,
  PositionStatus,
  UserSummary,
} from '@mulligan/schemas';
import { PositionStatus as PositionStatusEnum } from '@mulligan/schemas';
import { unavailable } from '../../common/api-exception.js';
import {
  type ChainConfig,
  type ChainReader,
  PRICE_FEED,
  type PriceFeed,
  SOLANA_CLIENT,
  type SolanaClient,
} from '../../contracts/index.js';
import {
  type DecodedConfig,
  type DecodedMarket,
  type DecodedPosition,
  MULLIGAN_PROGRAM,
  type MulliganProgram,
  type WithAddress,
} from '../../infra/solana/program-types.js';
import { createPdas, type Pdas } from '../../infra/solana/pdas.js';
import {
  decodeSymbol,
  mapConfig,
  mapMarket,
  mapPool,
  mapPosition,
  mapUser,
  positionContext,
} from './account-mappers.js';
import { fetchMintSupplies, fetchWalletBalances } from './token-reads.js';

/** Decoded on-chain state as @mulligan/schemas objects. Exported as CHAIN_READER. */
@Injectable()
export class ChainReaderService implements ChainReader {
  private readonly pdas: Pdas;
  private priceFeed?: PriceFeed;

  constructor(
    @Inject(SOLANA_CLIENT) private readonly solana: SolanaClient,
    @Inject(MULLIGAN_PROGRAM) private readonly program: MulliganProgram,
    @Inject(ModuleRef) private readonly moduleRef: ModuleRef,
  ) {
    this.pdas = createPdas(program.address);
  }

  async getConfig(): Promise<ChainConfig> {
    return mapConfig(await this.rawConfig());
  }

  async listMarkets(): Promise<Market[]> {
    const markets = await this.program.listMarkets();
    return markets
      .map(({ address: a, data }) => this.toMarket(a, data))
      .sort((x, y) => x.symbol.localeCompare(y.symbol));
  }

  async getMarket(symbol: string): Promise<Market | null> {
    const marketAddress = await this.pdas.market(symbol);
    const data = await this.program.fetchMarket(marketAddress);
    return data ? this.toMarket(marketAddress, data) : null;
  }

  async getPool(): Promise<Pool> {
    const pool = await this.program.fetchPool();
    if (!pool)
      throw unavailable('not_initialized', 'The pool is not initialized yet');
    const [supply] = await fetchMintSupplies(this.solana.rpc, [
      pool.data.lpMint,
    ]);
    return mapPool(pool.address, pool.data, supply ?? 0n);
  }

  async getPosition(positionAddress: string): Promise<Position | null> {
    const addr = address(positionAddress);
    const data = await this.program.fetchPosition(addr);
    if (!data) return null;
    const [config, market] = await Promise.all([
      this.rawConfig(),
      this.program.fetchMarket(data.market),
    ]);
    if (!market)
      throw new Error(`Market ${data.market} of position ${addr} not found`);
    return mapPosition(addr, data, positionContext(market, config));
  }

  async listPositionsByOwner(owner: string): Promise<Position[]> {
    return this.mapPositions(
      await this.program.listPositions({ owner: address(owner) }),
    );
  }

  async listPositionsByStatus(statuses: PositionStatus[]): Promise<Position[]> {
    const lists = await Promise.all(
      [...new Set(statuses)].map((s) =>
        this.program.listPositions({
          status: PositionStatusEnum.options.indexOf(s),
        }),
      ),
    );
    return this.mapPositions(lists.flat());
  }

  async getUser(wallet: string): Promise<UserSummary> {
    const owner = address(wallet);
    const [config, pool, user] = await Promise.all([
      this.rawConfig(),
      this.program.fetchPool(),
      this.program.fetchUserAccount(owner),
    ]);
    const mints = pool
      ? [config.usdcMint, pool.data.lpMint]
      : [config.usdcMint];
    const [usdc = 0n, lp = 0n] = await fetchWalletBalances(
      this.solana.rpc,
      owner,
      mints,
    );
    return mapUser(owner, user, { usdc, lp }, config.faucetCooldownS);
  }

  private async rawConfig(): Promise<DecodedConfig> {
    const config = await this.program.fetchConfig();
    if (!config)
      throw unavailable(
        'not_initialized',
        'The program is not initialized yet',
      );
    return config;
  }

  private async mapPositions(
    positions: WithAddress<DecodedPosition>[],
  ): Promise<Position[]> {
    if (positions.length === 0) return [];
    const [config, markets] = await Promise.all([
      this.rawConfig(),
      this.program.listMarkets(),
    ]);
    const byAddress = new Map<Address, DecodedMarket>(
      markets.map((m) => [m.address, m.data]),
    );
    return positions
      .flatMap(({ address: a, data }) => {
        const market = byAddress.get(data.market);
        return market
          ? [mapPosition(a, data, positionContext(market, config))]
          : [];
      })
      .sort(
        (x, y) =>
          Number(BigInt(y.nonce) - BigInt(x.nonce)) ||
          x.address.localeCompare(y.address),
      );
  }

  private toMarket(marketAddress: Address, data: DecodedMarket): Market {
    const mark = this.feed()?.latest(decodeSymbol(data));
    return mapMarket(marketAddress, data, mark ? mark.priceE8 : null);
  }

  /** PRICE_FEED is resolved lazily so A3's price module may depend on CHAIN_READER without a cycle. */
  private feed(): PriceFeed | null {
    if (!this.priceFeed) {
      try {
        this.priceFeed = this.moduleRef.get<PriceFeed>(PRICE_FEED, {
          strict: false,
        });
      } catch {
        return null;
      }
    }
    return this.priceFeed;
  }
}
