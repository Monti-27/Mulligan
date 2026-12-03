import { readFileSync } from "node:fs";
import {
  address,
  appendTransactionMessageInstructions,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getAddressEncoder,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { z } from "zod";

export const TOKEN_PROGRAM_ADDRESS = address("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const ASSOCIATED_TOKEN_PROGRAM_ADDRESS = address("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

export type Rpc = ReturnType<typeof createSolanaRpc>;

export interface Chain {
  rpc: Rpc;
  dryRun: boolean;
  send(label: string, payer: KeyPairSigner, instructions: readonly Instruction[]): Promise<void>;
}

const keypairFile = z.array(z.number().int().min(0).max(255)).length(64);

export async function loadKeypair(path: string): Promise<KeyPairSigner> {
  const bytes = keypairFile.parse(JSON.parse(readFileSync(path, "utf8")));
  return createKeyPairSignerFromBytes(Uint8Array.from(bytes));
}

export function connect(rpcUrl: string, wsUrl: string, dryRun: boolean): Chain {
  const rpc = createSolanaRpc(rpcUrl);
  const rpcSubscriptions = createSolanaRpcSubscriptions(wsUrl);
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });
  return {
    rpc,
    dryRun,
    async send(label, payer, instructions) {
      if (dryRun) {
        console.log(`[dry-run] ${label}`);
        return;
      }
      const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
      const message = pipe(
        createTransactionMessage({ version: 0 }),
        (m) => setTransactionMessageFeePayerSigner(payer, m),
        (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
        (m) => appendTransactionMessageInstructions(instructions, m),
      );
      const signed = await signTransactionMessageWithSigners(message);
      assertIsSendableTransaction(signed);
      assertIsTransactionWithBlockhashLifetime(signed);
      await sendAndConfirm(signed, { commitment: "confirmed" });
      console.log(`${label}: ${getSignatureFromTransaction(signed)}`);
    },
  };
}

export async function findAssociatedTokenAddress(owner: Address, mint: Address): Promise<Address> {
  const encoder = getAddressEncoder();
  const [ata] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
    seeds: [encoder.encode(owner), encoder.encode(TOKEN_PROGRAM_ADDRESS), encoder.encode(mint)],
  });
  return ata;
}

export async function accountExists(rpc: Rpc, account: Address): Promise<boolean> {
  const { value } = await rpc.getAccountInfo(account, { encoding: "base64" }).send();
  return value !== null;
}

/** SPL token balance in base units, 0 when the account does not exist. */
export async function tokenBalance(rpc: Rpc, account: Address): Promise<bigint> {
  if (!(await accountExists(rpc, account))) return 0n;
  const { value } = await rpc.getTokenAccountBalance(account).send();
  return BigInt(value.amount);
}
