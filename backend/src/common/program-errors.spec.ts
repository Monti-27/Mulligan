import { HttpStatus } from '@nestjs/common';
import {
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
  SolanaError,
} from '@solana/kit';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { ApiException } from './api-exception.js';
import {
  customCodeFromTransactionError,
  describeTransactionError,
  programErrorInfo,
  programRuleViolation,
  toApiExceptionFromSolana,
} from './program-errors.js';

const preflightFailure = (code: number) =>
  new SolanaError(
    SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
    {
      accounts: null,
      loadedAccountsDataSize: undefined,
      logs: ['Program log: AnchorError'],
      replacementBlockhash: undefined,
      returnData: null,
      unitsConsumed: 1000n,
      cause: new SolanaError(SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM, {
        code,
        index: 0,
      }),
    } as never,
  );

describe('program errors', () => {
  it('follows SPEC 3.5 order from 6000', () => {
    expect(programErrorInfo(6000)?.code).toBe('paused');
    expect(programErrorInfo(6007)?.code).toBe('invalid_status');
    expect(programErrorInfo(6008)?.message).toBe('The mulligan window has closed');
    expect(programErrorInfo(6022)?.code).toBe('invalid_price');
    expect(programErrorInfo(6023)).toBeNull();
    expect(programErrorInfo(5999)).toBeNull();
  });

  it('maps a preflight failure with a custom code to a stable ApiError', () => {
    const mapped = toApiExceptionFromSolana(preflightFailure(6017));
    expect(mapped).toBeInstanceOf(ApiException);
    expect(mapped!.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(mapped!.toBody()).toEqual({
      code: 'faucet_cooldown',
      message: 'Faucet cooldown is still running',
      details: { programError: 6017 },
    });
  });

  it('reads custom codes from raw transaction errors', () => {
    const err = { InstructionError: [1, { Custom: 6014 }] };
    expect(customCodeFromTransactionError(err)).toBe(6014);
    expect(describeTransactionError(err)).toBe(
      'Too early to cancel, the request may still fill',
    );
    expect(customCodeFromTransactionError('AccountInUse')).toBeNull();
  });

  it('builds pre-check violations by SPEC name', () => {
    const e = programRuleViolation('MulliganWindowClosed', { mulliganUntil: 5 });
    expect(e.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(e.toBody()).toMatchObject({
      code: 'mulligan_window_closed',
      details: { mulliganUntil: 5 },
    });
  });

  it('filter renders unknown errors as a 500 without leaking internals', () => {
    const filter = new AllExceptionsFilter();
    expect(filter.toApiError(new Error('db password wrong'))).toEqual({
      status: 500,
      body: { code: 'internal_error', message: 'Something went wrong' },
    });
    expect(filter.toApiError(preflightFailure(6007)).body.code).toBe(
      'invalid_status',
    );
  });
});
