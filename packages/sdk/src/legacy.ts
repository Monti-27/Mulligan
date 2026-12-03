import { isSignerRole, isWritableRole, type Instruction } from "@solana/kit";
import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { Buffer } from "buffer";

/**
 * Kit instruction -> web3.js TransactionInstruction. Only for the Pyth receiver SDK, which
 * builds web3.js transactions. Signer and writable flags come from the Kit account roles.
 */
export function toLegacyInstruction(instruction: Instruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(instruction.programAddress),
    keys: (instruction.accounts ?? []).map((account) => ({
      pubkey: new PublicKey(account.address),
      isSigner: isSignerRole(account.role),
      isWritable: isWritableRole(account.role),
    })),
    data: Buffer.from(instruction.data ?? new Uint8Array()),
  });
}
