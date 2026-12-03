import {
  type Address,
  getAddressEncoder,
  getProgramDerivedAddress,
  getU64Encoder,
  getUtf8Encoder,
  type ReadonlyUint8Array,
} from '@solana/kit';

/**
 * PDA derivation for SPEC 3.1 seeds against the configured program id (PROGRAM_ID), so a
 * devnet redeploy under a new id needs no client regeneration.
 */
export function createPdas(programAddress: Address) {
  const utf8 = getUtf8Encoder();
  const addr = getAddressEncoder();
  const u64 = getU64Encoder();
  const find = async (seeds: Array<string | ReadonlyUint8Array>) =>
    (
      await getProgramDerivedAddress({
        programAddress,
        seeds: seeds.map((s) => (typeof s === 'string' ? utf8.encode(s) : s)),
      })
    )[0];
  return {
    config: () => find(['config']),
    pool: () => find(['pool']),
    vault: () => find(['vault']),
    lpMint: () => find(['lp_mint']),
    mintAuthority: () => find(['mint_authority']),
    market: (symbol: string) => find(['market', utf8.encode(symbol)]),
    user: (owner: Address) => find(['user', addr.encode(owner)]),
    position: (owner: Address, nonce: bigint) =>
      find(['position', addr.encode(owner), u64.encode(nonce)]),
  };
}

export type Pdas = ReturnType<typeof createPdas>;
