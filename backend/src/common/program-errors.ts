import { HttpStatus } from '@nestjs/common';
import {
  isSolanaError,
  type SolanaErrorCode,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
  SOLANA_ERROR__TRANSACTION_ERROR__BLOCKHASH_NOT_FOUND,
  SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE,
} from '@solana/kit';
import { ApiException } from './api-exception.js';

/** Anchor `#[error_code]` offset. */
export const PROGRAM_ERROR_BASE = 6000;

interface ProgramErrorInfo {
  /** SPEC 3.5 variant name. */
  name: string;
  code: string;
  message: string;
  status: HttpStatus;
}

const S = HttpStatus;

/** SPEC 3.5, in order. Index + 6000 is the on-chain code. */
const PROGRAM_ERRORS: readonly ProgramErrorInfo[] = [
  {
    name: 'Paused',
    code: 'paused',
    message: 'Trading is paused right now',
    status: S.SERVICE_UNAVAILABLE,
  },
  {
    name: 'Unauthorized',
    code: 'unauthorized',
    message: 'This wallet is not allowed to do that',
    status: S.FORBIDDEN,
  },
  {
    name: 'InvalidFeed',
    code: 'invalid_feed',
    message: 'Price feed does not match this market',
    status: S.BAD_REQUEST,
  },
  {
    name: 'StalePrice',
    code: 'stale_price',
    message: 'Price is too old, try again',
    status: S.SERVICE_UNAVAILABLE,
  },
  {
    name: 'PriceBeforeRequest',
    code: 'price_before_request',
    message: 'Price update is older than the request',
    status: S.CONFLICT,
  },
  {
    name: 'FillTooLate',
    code: 'fill_too_late',
    message: 'Fill window passed, the request can be cancelled',
    status: S.CONFLICT,
  },
  {
    name: 'ConfidenceTooWide',
    code: 'confidence_too_wide',
    message: 'Oracle price is too uncertain right now',
    status: S.SERVICE_UNAVAILABLE,
  },
  {
    name: 'InvalidStatus',
    code: 'invalid_status',
    message: 'Position is not in a state that allows this',
    status: S.CONFLICT,
  },
  {
    name: 'MulliganWindowClosed',
    code: 'mulligan_window_closed',
    message: 'The mulligan window has closed',
    status: S.CONFLICT,
  },
  {
    name: 'MulliganWindowDisabled',
    code: 'mulligan_window_disabled',
    message: 'That mulligan window is not available',
    status: S.BAD_REQUEST,
  },
  {
    name: 'LeverageOutOfRange',
    code: 'leverage_out_of_range',
    message: 'Leverage is outside the allowed range',
    status: S.BAD_REQUEST,
  },
  {
    name: 'CollateralTooSmall',
    code: 'collateral_too_small',
    message: 'Collateral is below the minimum',
    status: S.BAD_REQUEST,
  },
  {
    name: 'PositionTooLarge',
    code: 'position_too_large',
    message: 'Position is larger than the market allows',
    status: S.BAD_REQUEST,
  },
  {
    name: 'NotLiquidatable',
    code: 'not_liquidatable',
    message: 'Position is not liquidatable',
    status: S.CONFLICT,
  },
  {
    name: 'CancelTooEarly',
    code: 'cancel_too_early',
    message: 'Too early to cancel, the request may still fill',
    status: S.CONFLICT,
  },
  {
    name: 'SigmaStepTooLarge',
    code: 'sigma_step_too_large',
    message: 'Volatility update is too large',
    status: S.BAD_REQUEST,
  },
  {
    name: 'SigmaBelowFloor',
    code: 'sigma_below_floor',
    message: 'Volatility is below the floor',
    status: S.BAD_REQUEST,
  },
  {
    name: 'FaucetCooldown',
    code: 'faucet_cooldown',
    message: 'Faucet cooldown is still running',
    status: S.TOO_MANY_REQUESTS,
  },
  {
    name: 'WithdrawExceedsFree',
    code: 'withdraw_exceeds_free',
    message: 'Withdrawal exceeds free pool liquidity',
    status: S.CONFLICT,
  },
  {
    name: 'MathOverflow',
    code: 'math_overflow',
    message: 'Amount is too large',
    status: S.BAD_REQUEST,
  },
  {
    name: 'InvalidNonce',
    code: 'invalid_nonce',
    message: 'Trade nonce is out of date, request a new transaction',
    status: S.CONFLICT,
  },
  {
    name: 'InvalidParams',
    code: 'invalid_params',
    message: 'Invalid parameters',
    status: S.BAD_REQUEST,
  },
  {
    name: 'InvalidPrice',
    code: 'invalid_price',
    message: 'Price is invalid',
    status: S.BAD_REQUEST,
  },
];

/** Looks up a custom program error code (6000+). */
export function programErrorInfo(code: number): ProgramErrorInfo | null {
  return PROGRAM_ERRORS[code - PROGRAM_ERROR_BASE] ?? null;
}

/** Looks up a program error by its SPEC 3.5 variant name (e.g. `LeverageOutOfRange`). */
export function programErrorByName(name: string): ProgramErrorInfo | null {
  return PROGRAM_ERRORS.find((e) => e.name === name) ?? null;
}

/**
 * The ApiException the chain would produce for this rule, used by pre-checks so a doomed
 * transaction is never handed to the wallet.
 */
export function programRuleViolation(
  name: string,
  details?: unknown,
): ApiException {
  const info = programErrorByName(name);
  if (!info) throw new Error(`Unknown program error name ${name}`);
  return new ApiException(info.code, info.message, info.status, details);
}

/** Finds a custom program error code anywhere in a Kit error's cause chain. */
export function findCustomErrorCode(error: unknown): number | null {
  let current: unknown = error;
  for (
    let depth = 0;
    current !== undefined && current !== null && depth < 8;
    depth++
  ) {
    if (isSolanaError(current, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM))
      return current.context.code;
    current = current instanceof Error ? current.cause : undefined;
  }
  return null;
}

/** Custom code inside a raw RPC `TransactionError` such as `{ InstructionError: [0, { Custom: 6007 }] }`. */
export function customCodeFromTransactionError(err: unknown): number | null {
  if (typeof err !== 'object' || err === null || !('InstructionError' in err))
    return null;
  const detail: unknown = (err as { InstructionError: unknown })
    .InstructionError;
  if (!Array.isArray(detail)) return null;
  const inner: unknown = detail[1];
  if (typeof inner !== 'object' || inner === null || !('Custom' in inner))
    return null;
  const custom: unknown = (inner as { Custom: unknown }).Custom;
  return typeof custom === 'number' || typeof custom === 'bigint'
    ? Number(custom)
    : null;
}

/** Human message for a failed on-chain transaction error, for tx stream events. */
export function describeTransactionError(err: unknown): string {
  const code = customCodeFromTransactionError(err);
  const info = code === null ? null : programErrorInfo(code);
  if (info) return info.message;
  return typeof err === 'string'
    ? err
    : JSON.stringify(err, (_k, v: unknown) =>
        typeof v === 'bigint' ? v.toString() : v,
      );
}

/** Maps a Kit RPC/simulation error to an ApiException when it is recognisable, else null. */
export function toApiExceptionFromSolana(error: unknown): ApiException | null {
  const custom = findCustomErrorCode(error);
  if (custom !== null) {
    const info = programErrorInfo(custom);
    if (info)
      return new ApiException(info.code, info.message, info.status, {
        programError: custom,
      });
    return new ApiException(
      'program_error',
      `Program error ${custom}`,
      HttpStatus.BAD_REQUEST,
      {
        programError: custom,
      },
    );
  }
  if (hasCause(error, SOLANA_ERROR__TRANSACTION_ERROR__BLOCKHASH_NOT_FOUND)) {
    return new ApiException(
      'tx_expired',
      'Transaction expired, request a new one',
      HttpStatus.GONE,
    );
  }
  if (
    hasCause(error, SOLANA_ERROR__TRANSACTION_ERROR__INSUFFICIENT_FUNDS_FOR_FEE)
  ) {
    return new ApiException(
      'gas_wallet_empty',
      'Relayer is out of SOL, try again later',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
  if (
    isSolanaError(
      error,
      SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
    )
  ) {
    return new ApiException(
      'simulation_failed',
      'Transaction simulation failed',
      HttpStatus.BAD_REQUEST,
      {
        logs: error.context.logs ?? null,
      },
    );
  }
  return null;
}

function hasCause(error: unknown, code: SolanaErrorCode): boolean {
  let current: unknown = error;
  for (
    let depth = 0;
    current !== undefined && current !== null && depth < 8;
    depth++
  ) {
    if (isSolanaError(current, code)) return true;
    current = current instanceof Error ? current.cause : undefined;
  }
  return false;
}
