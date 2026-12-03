import {
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  getUtf8Encoder,
  type Address,
  type ProgramDerivedAddress,
} from "@solana/kit";
import { MULLIGAN_PROGRAM_ADDRESS } from "./generated/programs/index.js";

/**
 * PDAs with the SPEC 3.1 seeds. Every finder takes an optional program address so the backend
 * can pass its PROGRAM_ID env value; it defaults to the IDL's address.
 */
export interface PdaOptions {
  programAddress?: Address;
}

const MAX_SYMBOL_BYTES = 8;
const utf8 = getUtf8Encoder();

function derive(seeds: (string | Uint8Array)[], options: PdaOptions): Promise<ProgramDerivedAddress> {
  return getProgramDerivedAddress({
    programAddress: options.programAddress ?? MULLIGAN_PROGRAM_ADDRESS,
    seeds: seeds.map((seed) => (typeof seed === "string" ? utf8.encode(seed) : seed)),
  });
}

export const findConfigPda = (options: PdaOptions = {}) => derive(["config"], options);
export const findPoolPda = (options: PdaOptions = {}) => derive(["pool"], options);
export const findVaultPda = (options: PdaOptions = {}) => derive(["vault"], options);
export const findLpMintPda = (options: PdaOptions = {}) => derive(["lp_mint"], options);
export const findTestUsdcMintPda = (options: PdaOptions = {}) => derive(["test_usdc"], options);
export const findMintAuthorityPda = (options: PdaOptions = {}) => derive(["mint_authority"], options);

/** `b"market", symbol` with a 1..=8 byte utf8 symbol. */
export async function findMarketPda(symbol: string, options: PdaOptions = {}): Promise<ProgramDerivedAddress> {
  const bytes = utf8.encode(symbol);
  if (bytes.length < 1 || bytes.length > MAX_SYMBOL_BYTES) {
    throw new RangeError(`market symbol must be 1..=${MAX_SYMBOL_BYTES} bytes`);
  }
  return derive(["market", new Uint8Array(bytes)], options);
}

/** `b"user", owner`. */
export async function findUserPda(owner: Address, options: PdaOptions = {}): Promise<ProgramDerivedAddress> {
  return derive(["user", new Uint8Array(getAddressEncoder().encode(owner))], options);
}

/** `b"position", owner, nonce as u64 little-endian`. */
export async function findPositionPda(owner: Address, nonce: bigint | number, options: PdaOptions = {}): Promise<ProgramDerivedAddress> {
  const ownerBytes = new Uint8Array(getAddressEncoder().encode(owner));
  return derive(["position", ownerBytes, new Uint8Array(getU64Encoder().encode(nonce))], options);
}
