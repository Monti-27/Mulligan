import { getBase58Encoder } from '@solana/kit';

const KEYPAIR_BYTES = 64;

/**
 * Decodes a 64-byte Solana keypair secret given as base58 or as a JSON array of numbers
 * (the `solana-keygen` file format). Throws without echoing the secret.
 */
export function parseKeypairSecret(secret: string, name: string): Uint8Array {
  const trimmed = secret.trim();
  let bytes: Uint8Array;
  if (trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(`${name} is not valid JSON`);
    }
    if (
      !Array.isArray(parsed) ||
      !parsed.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ) {
      throw new Error(`${name} must be a JSON array of bytes`);
    }
    bytes = Uint8Array.from(parsed as number[]);
  } else {
    try {
      bytes = Uint8Array.from(getBase58Encoder().encode(trimmed));
    } catch {
      throw new Error(`${name} is not valid base58`);
    }
  }
  if (bytes.length !== KEYPAIR_BYTES) {
    throw new Error(
      `${name} must decode to ${KEYPAIR_BYTES} bytes, got ${bytes.length}`,
    );
  }
  return bytes;
}
