import { z } from 'zod';
import { Address, TxSignature } from '@mulligan/schemas';

/**
 * Helius webhook bodies: an array of transactions. "raw" webhooks carry getTransaction JSON
 * (account keys, header, compiled instructions); "enhanced" ones carry resolved instructions.
 * Both are accepted; anything else is rejected.
 */
const CompiledInstruction = z.object({
  programIdIndex: z.number().int().nonnegative(),
  accounts: z.array(z.number().int().nonnegative()),
});

const ParsedKey = z.object({ pubkey: Address, signer: z.boolean(), writable: z.boolean() });

const RawTransaction = z.object({
  slot: z.number().int().nonnegative(),
  meta: z
    .object({
      err: z.unknown().nullish(),
      loadedAddresses: z.object({ writable: z.array(Address), readonly: z.array(Address) }).nullish(),
      innerInstructions: z
        .array(z.object({ index: z.number().int(), instructions: z.array(CompiledInstruction) }))
        .nullish(),
    })
    .nullish(),
  transaction: z.object({
    signatures: z.array(TxSignature).min(1),
    message: z.object({
      accountKeys: z.array(z.union([Address, ParsedKey])),
      header: z
        .object({
          numRequiredSignatures: z.number().int().nonnegative(),
          numReadonlySignedAccounts: z.number().int().nonnegative(),
          numReadonlyUnsignedAccounts: z.number().int().nonnegative(),
        })
        .optional(),
      instructions: z.array(CompiledInstruction),
    }),
  }),
});

const EnhancedInstruction = z.object({
  programId: Address,
  accounts: z.array(Address),
  innerInstructions: z.array(z.object({ programId: Address, accounts: z.array(Address) })).nullish(),
});

const EnhancedTransaction = z.object({
  signature: TxSignature,
  slot: z.number().int().nonnegative(),
  feePayer: Address.optional(),
  transactionError: z.unknown().nullish(),
  instructions: z.array(EnhancedInstruction),
});

export const HeliusWebhookPayload = z.array(z.union([RawTransaction, EnhancedTransaction]));
export type HeliusWebhookPayload = z.infer<typeof HeliusWebhookPayload>;
type RawTransaction = z.infer<typeof RawTransaction>;
type EnhancedTransaction = z.infer<typeof EnhancedTransaction>;

/** A successful transaction that called the program, and the accounts it may have changed. */
export interface ProgramTouch {
  signature: string;
  slot: number;
  /** Writable non-signer accounts of the program's instructions (positions live here). */
  accounts: string[];
}

export function programTouches(payload: HeliusWebhookPayload, programId: string): ProgramTouch[] {
  const out: ProgramTouch[] = [];
  for (const tx of payload) {
    const touch = 'transaction' in tx ? fromRaw(tx, programId) : fromEnhanced(tx, programId);
    if (touch) out.push(touch);
  }
  return out;
}

function fromRaw(tx: RawTransaction, programId: string): ProgramTouch | null {
  if (tx.meta?.err) return null;
  const { message, signatures } = tx.transaction;
  const keys = accountTable(tx);
  const instructions = [
    ...message.instructions,
    ...(tx.meta?.innerInstructions ?? []).flatMap((inner) => inner.instructions),
  ].filter((ix) => keys[ix.programIdIndex]?.address === programId);
  if (instructions.length === 0) return null;
  const accounts = new Set<string>();
  for (const ix of instructions) {
    for (const index of ix.accounts) {
      const key = keys[index];
      if (key && key.writable && !key.signer) accounts.add(key.address);
    }
  }
  return { signature: signatures[0] ?? '', slot: tx.slot, accounts: [...accounts] };
}

interface KeyInfo {
  address: string;
  signer: boolean;
  writable: boolean;
}

/**
 * Static keys (flags from the message header, or jsonParsed flags), then v0 loaded writable, then
 * loaded readonly. Without a header every key counts as a writable non-signer: over-including
 * only costs a getPosition that returns null.
 */
function accountTable(tx: RawTransaction): KeyInfo[] {
  const { accountKeys, header } = tx.transaction.message;
  const statics = accountKeys.map((key, i): KeyInfo => {
    if (typeof key !== 'string') return { address: key.pubkey, signer: key.signer, writable: key.writable };
    if (!header) return { address: key, signer: false, writable: true };
    const signers = header.numRequiredSignatures;
    if (i < signers) {
      return { address: key, signer: true, writable: i < signers - header.numReadonlySignedAccounts };
    }
    return { address: key, signer: false, writable: i < accountKeys.length - header.numReadonlyUnsignedAccounts };
  });
  const loaded = tx.meta?.loadedAddresses;
  return [
    ...statics,
    ...(loaded?.writable ?? []).map((address) => ({ address, signer: false, writable: true })),
    ...(loaded?.readonly ?? []).map((address) => ({ address, signer: false, writable: false })),
  ];
}

/** Enhanced payloads carry no writable flags: every non-fee-payer account of the program's calls. */
function fromEnhanced(tx: EnhancedTransaction, programId: string): ProgramTouch | null {
  if (tx.transactionError) return null;
  const calls = tx.instructions.flatMap((ix) => [ix, ...(ix.innerInstructions ?? [])]);
  const mine = calls.filter((ix) => ix.programId === programId);
  if (mine.length === 0) return null;
  const accounts = new Set(mine.flatMap((ix) => ix.accounts));
  if (tx.feePayer) accounts.delete(tx.feePayer);
  accounts.delete(programId);
  return { signature: tx.signature, slot: tx.slot, accounts: [...accounts] };
}
