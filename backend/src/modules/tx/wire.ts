import { createPublicKey, verify } from 'node:crypto';
import {
  type Address,
  getAddressEncoder,
  getBase58Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  getTransactionEncoder,
  type ReadonlyUint8Array,
  type SignatureBytes,
  type Transaction,
  type TransactionMessageBytes,
} from '@solana/kit';

const SIGNATURE_BYTES = 64;

/** Ed25519 check with node:crypto, using the wallet address as the raw 32-byte public key. */
export function verifyEd25519(
  wallet: Address,
  message: ReadonlyUint8Array,
  signature: ReadonlyUint8Array,
): boolean {
  if (signature.length !== SIGNATURE_BYTES) return false;
  const raw = Buffer.from(getAddressEncoder().encode(wallet));
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') },
    format: 'jwk',
  });
  return verify(null, Buffer.from(message), key, Buffer.from(signature));
}

/** base58 signature string -> 64 bytes, or null when malformed. */
export function decodeBase58Signature(value: string): SignatureBytes | null {
  try {
    const bytes = getBase58Encoder().encode(value);
    return bytes.length === SIGNATURE_BYTES ? (bytes as SignatureBytes) : null;
  } catch {
    return null;
  }
}

/** base64 wire transaction -> Kit Transaction, or null when malformed. */
export function decodeWireTransaction(base64: string): Transaction | null {
  try {
    return getTransactionDecoder().decode(Buffer.from(base64, 'base64'));
  } catch {
    return null;
  }
}

/** Required signers of a compiled message, in the order their signatures go on the wire. */
export function messageSigners(messageBytes: ReadonlyUint8Array): Address[] {
  const compiled = getCompiledTransactionMessageDecoder().decode(messageBytes);
  return compiled.staticAccounts.slice(0, compiled.header.numSignerAccounts);
}

export function bytesEqual(
  a: ReadonlyUint8Array,
  b: ReadonlyUint8Array,
): boolean {
  return (
    a.length === b.length &&
    Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0
  );
}

/** Wire bytes (base64) with signatures placed in the message's signer order. */
export function assembleWireTransaction(
  messageBytes: ReadonlyUint8Array,
  signaturesBySigner: ReadonlyMap<Address, SignatureBytes>,
): string {
  const signatures: Record<Address, SignatureBytes | null> = {};
  for (const signer of messageSigners(messageBytes)) {
    const signature = signaturesBySigner.get(signer);
    if (!signature)
      throw new Error(`Missing signature for required signer ${signer}`);
    signatures[signer] = signature;
  }
  const tx: Transaction = {
    messageBytes: messageBytes as TransactionMessageBytes,
    signatures,
  };
  return Buffer.from(getTransactionEncoder().encode(tx)).toString('base64');
}
