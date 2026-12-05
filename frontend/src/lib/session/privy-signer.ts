import type { TxSigner } from "../data/source";

/**
 * Owner: A5. Pure helpers behind the Privy session: which connected wallet is the user's
 * active one, and how it signs (embedded: message bytes, external: wire transaction).
 */

const EMBEDDED_CLIENT_TYPES = new Set(["privy", "privy-v2"]);

export type WalletKind = TxSigner["kind"];

export interface ActiveWallet<W> {
  wallet: W;
  kind: WalletKind;
}

/** The part of a Privy `User` these helpers read (a Privy `User` satisfies it). */
export interface LinkedAccountsHolder {
  linkedAccounts: readonly { type: string; chainType?: string; walletClientType?: string; address?: string | null }[];
}

/** Solana wallets linked to the Privy user, split by whether Privy holds the key. */
export function linkedSolanaWallets(user: LinkedAccountsHolder | null): { embedded: Set<string>; external: Set<string> } {
  const embedded = new Set<string>();
  const external = new Set<string>();
  for (const account of user?.linkedAccounts ?? []) {
    if (account.type !== "wallet" || account.chainType !== "solana" || !account.address) continue;
    const isEmbedded = EMBEDDED_CLIENT_TYPES.has(account.walletClientType ?? "");
    (isEmbedded ? embedded : external).add(account.address);
  }
  return { embedded, external };
}

/** Prefers the embedded wallet; otherwise the first connected external wallet the user linked. */
export function pickActiveWallet<W extends { address: string }>(
  user: LinkedAccountsHolder | null,
  connected: readonly W[],
): ActiveWallet<W> | null {
  const { embedded, external } = linkedSolanaWallets(user);
  const embeddedWallet = connected.find((w) => embedded.has(w.address));
  if (embeddedWallet) return { wallet: embeddedWallet, kind: "embedded" };
  const externalWallet = connected.find((w) => external.has(w.address));
  return externalWallet ? { wallet: externalWallet, kind: "external" } : null;
}

export interface PrivySigningFns<W, C extends string> {
  signMessage(input: { message: Uint8Array; wallet: W }): Promise<{ signature: Uint8Array }>;
  signTransaction(input: { transaction: Uint8Array; wallet: W; chain: C }): Promise<{ signedTransaction: Uint8Array }>;
}

export function createPrivySigner<W extends { address: string }, C extends string>(
  active: ActiveWallet<W>,
  fns: PrivySigningFns<W, C>,
  chain: C,
): TxSigner {
  const { wallet, kind } = active;
  return {
    wallet: wallet.address,
    kind,
    signMessage: async (message) => (await fns.signMessage({ message, wallet })).signature,
    signTransaction: async (transaction) => (await fns.signTransaction({ transaction, wallet, chain })).signedTransaction,
  };
}
