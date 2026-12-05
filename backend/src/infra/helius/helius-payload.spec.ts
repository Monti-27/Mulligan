import { HeliusWebhookPayload, programTouches } from './helius-payload.js';

const PROGRAM = 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz';
const EXECUTOR = '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ';
const POSITION = '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin';
const MARKET = 'So11111111111111111111111111111111111111112';
const CONFIG = 'SysvarC1ock11111111111111111111111111111111';
const LOADED = 'Vote111111111111111111111111111111111111111';
const SIG = '3'.repeat(88);

/** getTransaction JSON as Helius raw webhooks deliver it. */
const raw = (programIndex: number, err: unknown = null) => ({
  slot: 123,
  blockTime: 1_700_000_000,
  meta: { err, loadedAddresses: { writable: [LOADED], readonly: [] }, innerInstructions: [] },
  transaction: {
    signatures: [SIG],
    message: {
      // [signer writable, writable, writable, readonly, readonly(program)]
      accountKeys: [EXECUTOR, POSITION, MARKET, CONFIG, PROGRAM],
      header: { numRequiredSignatures: 1, numReadonlySignedAccounts: 0, numReadonlyUnsignedAccounts: 2 },
      instructions: [{ programIdIndex: programIndex, accounts: [0, 3, 2, 1, 5], data: 'abc' }],
      recentBlockhash: 'x',
    },
  },
});

describe('programTouches', () => {
  it('collects writable non-signer accounts of program instructions (raw, v0 loaded keys included)', () => {
    const payload = HeliusWebhookPayload.parse([raw(4)]);
    expect(programTouches(payload, PROGRAM)).toEqual([
      { signature: SIG, slot: 123, accounts: [MARKET, POSITION, LOADED] },
    ]);
  });

  it('skips failed transactions and transactions that do not call the program', () => {
    expect(programTouches(HeliusWebhookPayload.parse([raw(4, { InstructionError: [0, 'x'] })]), PROGRAM)).toEqual([]);
    expect(programTouches(HeliusWebhookPayload.parse([raw(3)]), PROGRAM)).toEqual([]);
  });

  it('accepts enhanced payloads, dropping the fee payer', () => {
    const payload = HeliusWebhookPayload.parse([
      {
        signature: SIG,
        slot: 9,
        feePayer: EXECUTOR,
        instructions: [{ programId: PROGRAM, accounts: [EXECUTOR, CONFIG, POSITION], innerInstructions: [] }],
      },
    ]);
    expect(programTouches(payload, PROGRAM)).toEqual([{ signature: SIG, slot: 9, accounts: [CONFIG, POSITION] }]);
  });
});
