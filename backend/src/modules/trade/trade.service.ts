import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { type Address, address } from '@solana/kit';
import {
  type CloseRequest,
  type Market,
  type OpenRequest,
  type Position,
  type PositionActionRequest,
  type QuoteRequest,
  QuoteResponse,
  Side,
  type UnsignedTx,
} from '@mulligan/schemas';
import { quote, type QuoteInput, QuoteInputError } from '@mulligan/sdk';
import {
  ApiException,
  forbidden,
  notFound,
  unavailable,
} from '../../common/api-exception.js';
import { programRuleViolation } from '../../common/program-errors.js';
import {
  type ChainConfig,
  CHAIN_READER,
  type ChainReader,
  PRICE_FEED,
  type PriceFeed,
} from '../../contracts/index.js';
import { createPdas, type Pdas } from '../../infra/solana/pdas.js';
import {
  MULLIGAN_PROGRAM,
  type MulliganProgram,
  type PositionActionInput,
} from '../../infra/solana/program-types.js';
import { TxBuilderService } from '../tx/tx-builder.service.js';

const nowS = () => Math.floor(Date.now() / 1000);
const PENDING: ReadonlySet<Position['status']> = new Set([
  'pending_open',
  'pending_close',
  'pending_mulligan',
]);

/** Quotes and request_* transaction building. Mirrors the program's checks before signing. */
@Injectable()
export class TradeService {
  private readonly pdas: Pdas;

  constructor(
    @Inject(CHAIN_READER) private readonly chain: ChainReader,
    @Inject(MULLIGAN_PROGRAM) private readonly program: MulliganProgram,
    @Inject(PRICE_FEED) private readonly prices: PriceFeed,
    @Inject(TxBuilderService) private readonly txs: TxBuilderService,
  ) {
    this.pdas = createPdas(program.address);
  }

  async quote(req: QuoteRequest): Promise<QuoteResponse> {
    const { config, market } = await this.marketAndConfig(req.symbol);
    const mark = this.prices.latest(req.symbol);
    if (!mark)
      throw unavailable(
        'price_unavailable',
        `No live ${req.symbol} price yet, try again shortly`,
      );
    return QuoteResponse.parse(
      runQuote({
        ...req,
        market,
        config,
        collateral: BigInt(req.collateral),
        markE8: mark.priceE8,
      }),
    );
  }

  async open(userId: string, req: OpenRequest): Promise<UnsignedTx> {
    const wallet = address(req.wallet);
    const [{ config, market }, user] = await Promise.all([
      this.marketAndConfig(req.symbol),
      this.program.fetchUserAccount(wallet),
    ]);
    const acceptablePrice = BigInt(req.acceptablePriceE8);
    // Same rules as request_open (pause, leverage, collateral, size, window, price > 0).
    runQuote({
      ...req,
      market,
      config,
      collateral: BigInt(req.collateral),
      markE8: acceptablePrice,
    });
    const nonce = user?.nextNonce ?? 0n;
    const position = await this.pdas.position(wallet, nonce);
    const instruction = await this.program.requestOpen({
      owner: wallet,
      market: address(market.address),
      position,
      usdcMint: address(config.usdcMint),
      nonce,
      side: Side.options.indexOf(req.side),
      collateral: BigInt(req.collateral),
      leverageX10: req.leverageX10,
      mulliganWindowIndex: req.mulliganWindowIndex,
      acceptablePrice,
    });
    return this.txs.build({
      wallet,
      userId,
      kind: 'request_open',
      position,
      instructions: [instruction],
    });
  }

  async close(userId: string, req: CloseRequest): Promise<UnsignedTx> {
    const { position, accounts } = await this.ownedPosition(req);
    if (position.status !== 'open')
      throw programRuleViolation('InvalidStatus', { status: position.status });
    const instruction = await this.program.requestClose({
      ...accounts,
      acceptablePrice: BigInt(req.acceptablePriceE8),
    });
    return this.txs.build({
      wallet: accounts.owner,
      userId,
      kind: 'request_close',
      position: accounts.position,
      instructions: [instruction],
    });
  }

  async mulligan(userId: string, req: PositionActionRequest): Promise<UnsignedTx> {
    const { position, accounts } = await this.ownedPosition(req);
    if (position.status !== 'open')
      throw programRuleViolation('InvalidStatus', { status: position.status });
    if (position.mulliganUntil === null) {
      throw new ApiException(
        'no_mulligan',
        'This trade was opened without an mulligan',
        HttpStatus.CONFLICT,
      );
    }
    if (nowS() > position.mulliganUntil)
      throw programRuleViolation('MulliganWindowClosed', {
        mulliganUntil: position.mulliganUntil,
      });
    const instruction = await this.program.requestMulligan(accounts);
    return this.txs.build({
      wallet: accounts.owner,
      userId,
      kind: 'request_mulligan',
      position: accounts.position,
      instructions: [instruction],
    });
  }

  async cancel(
    userId: string,
    req: PositionActionRequest,
  ): Promise<UnsignedTx> {
    const { position, accounts, config } = await this.ownedPosition(req);
    if (!PENDING.has(position.status) || position.requestedAt === null) {
      throw programRuleViolation('InvalidStatus', { status: position.status });
    }
    const canCancelAt = position.requestedAt + config.cancelAfterS + 1;
    if (nowS() < canCancelAt)
      throw programRuleViolation('CancelTooEarly', { canCancelAt });
    const instruction = await this.program.cancelRequest(accounts);
    return this.txs.build({
      wallet: accounts.owner,
      userId,
      kind: 'cancel_request',
      position: accounts.position,
      instructions: [instruction],
    });
  }

  private async marketAndConfig(
    symbol: string,
  ): Promise<{ config: ChainConfig; market: Market }> {
    const [config, market] = await Promise.all([
      this.chain.getConfig(),
      this.chain.getMarket(symbol),
    ]);
    if (!market) throw notFound('market_not_found', `No market ${symbol}`);
    return { config, market };
  }

  private async ownedPosition(req: PositionActionRequest): Promise<{
    position: Position;
    config: ChainConfig;
    accounts: PositionActionInput;
  }> {
    const [position, config] = await Promise.all([
      this.chain.getPosition(req.position),
      this.chain.getConfig(),
    ]);
    if (!position) throw notFound('position_not_found', 'Position not found');
    if (position.owner !== req.wallet)
      throw forbidden('not_owner', 'This position belongs to another wallet');
    const owner: Address = address(req.wallet);
    return {
      position,
      config,
      accounts: {
        owner,
        position: address(position.address),
        market: address(position.market),
        usdcMint: address(config.usdcMint),
      },
    };
  }
}

/** Runs the SDK quote and turns its rule violations into the matching API errors. */
function runQuote(input: QuoteInput): QuoteResponse {
  try {
    return quote(input);
  } catch (error) {
    if (error instanceof QuoteInputError)
      throw programRuleViolation(error.code, { reason: error.message });
    throw error;
  }
}
