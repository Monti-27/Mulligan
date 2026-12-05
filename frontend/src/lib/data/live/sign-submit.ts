import { getBase58Decoder, getBase64Decoder, getBase64Encoder } from "@solana/kit";
import type { TxSubmitRequest, UnsignedTx } from "@mulligan/schemas";
import type { ApiClient } from "../../api/api-client";
import type { TxResult, TxSigner } from "../source";

/**
 * Owner: A5. Signs a backend-built transaction and submits it.
 * Embedded Privy wallets sign the compiled message bytes (sent back as a base58 signature);
 * external wallets sign the full wire transaction (sent back as base64).
 */

const fromBase64 = (value: string): Uint8Array => new Uint8Array(getBase64Encoder().encode(value));
const toBase64 = (bytes: Uint8Array): string => getBase64Decoder().decode(bytes);
const toBase58 = (bytes: Uint8Array): string => getBase58Decoder().decode(bytes);

export async function buildSubmitRequest(unsigned: UnsignedTx, signer: TxSigner): Promise<TxSubmitRequest> {
  if (signer.kind === "embedded") {
    const signature = await signer.signMessage(fromBase64(unsigned.message));
    return { txId: unsigned.txId, signature: toBase58(signature) };
  }
  const signed = await signer.signTransaction(fromBase64(unsigned.transaction));
  return { txId: unsigned.txId, signedTransaction: toBase64(signed) };
}

export async function signAndSubmit(api: ApiClient, unsigned: UnsignedTx, signer: TxSigner): Promise<TxResult> {
  const body = await buildSubmitRequest(unsigned, signer);
  const submitted = await api.call("txSubmit", { body });
  return { signature: submitted.signature, position: unsigned.position };
}
