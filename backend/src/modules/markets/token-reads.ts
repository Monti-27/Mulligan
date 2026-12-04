import {
  type Address,
  fetchEncodedAccounts,
  type Rpc,
  type SolanaRpcApi,
} from '@solana/kit';
import {
  findAssociatedTokenPda,
  getMintDecoder,
  getTokenDecoder,
} from '@solana-program/token';

/**
 * SPL reads that work for both token programs: the owning program of each mint decides the
 * associated token account address, and both programs share the base account layouts.
 */
export async function fetchMintSupplies(
  rpc: Rpc<SolanaRpcApi>,
  mints: Address[],
): Promise<bigint[]> {
  const accounts = await fetchEncodedAccounts(rpc, mints);
  const decoder = getMintDecoder();
  return accounts.map((a) => (a.exists ? decoder.decode(a.data).supply : 0n));
}

export async function fetchWalletBalances(
  rpc: Rpc<SolanaRpcApi>,
  owner: Address,
  mints: Address[],
): Promise<bigint[]> {
  const mintAccounts = await fetchEncodedAccounts(rpc, mints);
  const atas = await Promise.all(
    mintAccounts.map(async (mint) =>
      mint.exists
        ? (
            await findAssociatedTokenPda({
              owner,
              mint: mint.address,
              tokenProgram: mint.programAddress,
            })
          )[0]
        : null,
    ),
  );
  const existing = atas.filter((a): a is Address => a !== null);
  const tokenAccounts = existing.length
    ? await fetchEncodedAccounts(rpc, existing)
    : [];
  const decoder = getTokenDecoder();
  const byAddress = new Map(
    tokenAccounts.map(
      (a) =>
        [a.address, a.exists ? decoder.decode(a.data).amount : 0n] as const,
    ),
  );
  return atas.map((a) => (a === null ? 0n : (byAddress.get(a) ?? 0n)));
}
