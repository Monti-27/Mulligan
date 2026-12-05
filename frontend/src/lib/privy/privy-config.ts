import type { PrivyClientConfig } from "@privy-io/react-auth";
import { toSolanaWalletConnectors } from "@privy-io/react-auth/solana";

/** Owner: A5. Privy setup for live mode. Mulligan runs on Solana devnet only (SPEC intro). */

export const SOLANA_CHAIN = "solana:devnet" as const;

export function createPrivyConfig(): PrivyClientConfig {
  return {
    loginMethods: ["google", "email", "wallet"],
    appearance: {
      theme: "dark",
      walletChainType: "solana-only",
      walletList: ["phantom", "solflare", "detected_solana_wallets"],
    },
    embeddedWallets: {
      ethereum: { createOnLogin: "off" },
      solana: { createOnLogin: "users-without-wallets" },
    },
    externalWallets: {
      solana: { connectors: toSolanaWalletConnectors(), chain: SOLANA_CHAIN },
    },
  };
}
