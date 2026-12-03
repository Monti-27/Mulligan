import type { Address, Instruction } from '@solana/kit';

/**
 * Decoded account shapes (SPEC 3.2), structurally matching the Codama output: u64/i64 are
 * bigint, smaller ints are number, enums are their u8 index, fixed byte arrays are array-like.
 */
export interface DecodedConfig {
  admin: Address;
  executor: Address;
  rentPayer: Address;
  usdcMint: Address;
  openFeeBps: number;
  closeFeeBps: number;
  protocolShareBps: number;
  mulliganMarkupBps: number;
  maxPriceAgeS: number;
  maxFillDelayS: number;
  cancelAfterS: number;
  maxConfBps: number;
  faucetAmount: bigint;
  faucetCooldownS: number;
  paused: boolean;
}

export interface DecodedPool {
  vault: Address;
  lpMint: Address;
  totalAssets: bigint;
  reserved: bigint;
  escrow: bigint;
  collateralLocked: bigint;
  protocolFees: bigint;
  feesEarned: bigint;
  premiumsEarned: bigint;
  refundsPaid: bigint;
  maxUtilizationBps: number;
}

export interface DecodedMulliganWindow {
  seconds: number;
  sqrtDayFraction1e6: number;
  enabled: boolean;
}

export interface DecodedMarket {
  symbol: ArrayLike<number>;
  symbolLen: number;
  feedId: ArrayLike<number>;
  sigmaDailyBps: number;
  sigmaFloorBps: number;
  sigmaMaxStepBps: number;
  sigmaUpdatedAt: bigint;
  longOi: bigint;
  shortOi: bigint;
  maxOiBps: number;
  maxPositionUsd: bigint;
  minCollateral: bigint;
  minLeverageX10: number;
  maxLeverageX10: number;
  maintenanceBps: number;
  maxProfitBps: number;
  mulliganWindows: ArrayLike<DecodedMulliganWindow>;
}

export interface DecodedUserAccount {
  owner: Address;
  nextNonce: bigint;
  lastFaucetAt: bigint;
  trades: number;
  mulligans: number;
  totalRefunded: bigint;
}

export interface DecodedPosition {
  owner: Address;
  market: Address;
  nonce: bigint;
  side: number;
  status: number;
  collateral: bigint;
  sizeUsd: bigint;
  entryPrice: bigint;
  openedAt: bigint;
  mulliganWindowIndex: number;
  mulliganUntil: bigint;
  mulliganPremium: bigint;
  mulliganCap: bigint;
  reserved: bigint;
  pending: number;
  requestedAt: bigint;
  acceptablePrice: bigint;
  escrow: bigint;
  exitPrice: bigint;
  pnl: bigint;
  refund: bigint;
  feesPaid: bigint;
  closedAt: bigint;
  rejectReason: number;
}

export interface WithAddress<T> {
  address: Address;
  data: T;
}

export interface RequestOpenInput {
  owner: Address;
  market: Address;
  position: Address;
  usdcMint: Address;
  nonce: bigint;
  /** 0 long, 1 short */
  side: number;
  collateral: bigint;
  leverageX10: number;
  mulliganWindowIndex: number | null;
  acceptablePrice: bigint;
}

export interface PositionActionInput {
  owner: Address;
  position: Address;
  market: Address;
  usdcMint: Address;
}

export interface TokenActionInput {
  owner: Address;
  usdcMint: Address;
  lpMint: Address;
}

/**
 * Every call into the generated Mulligan client goes through this interface (implemented in
 * program.ts), so a Codama name change touches one file. Fee payer and rent payer are the gas
 * wallet; `owner` instructions carry a no-op signer that the user's wallet fills in.
 */
export interface MulliganProgram {
  readonly address: Address;
  fetchConfig(): Promise<DecodedConfig | null>;
  fetchPool(): Promise<WithAddress<DecodedPool> | null>;
  fetchMarket(address: Address): Promise<DecodedMarket | null>;
  listMarkets(): Promise<WithAddress<DecodedMarket>[]>;
  fetchUserAccount(owner: Address): Promise<DecodedUserAccount | null>;
  fetchPosition(address: Address): Promise<DecodedPosition | null>;
  /** getProgramAccounts on Position accounts, memcmp on owner (offset 8) and/or status (offset 81). */
  listPositions(filter: {
    owner?: Address;
    status?: number;
  }): Promise<WithAddress<DecodedPosition>[]>;

  requestOpen(input: RequestOpenInput): Promise<Instruction>;
  requestClose(
    input: PositionActionInput & { acceptablePrice: bigint },
  ): Promise<Instruction>;
  requestMulligan(input: PositionActionInput): Promise<Instruction>;
  cancelRequest(input: PositionActionInput): Promise<Instruction>;
  faucet(input: { owner: Address; usdcMint: Address }): Promise<Instruction>;
  lpDeposit(input: TokenActionInput & { amount: bigint }): Promise<Instruction>;
  lpWithdraw(
    input: TokenActionInput & { shares: bigint },
  ): Promise<Instruction>;
}

export const MULLIGAN_PROGRAM = Symbol('MULLIGAN_PROGRAM');
