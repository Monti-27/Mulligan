"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useSignMessage, useSignTransaction, useWallets } from "@privy-io/react-auth/solana";
import { useCallback, useMemo } from "react";
import { SOLANA_CHAIN } from "../privy/privy-config";
import { createPrivySigner, pickActiveWallet } from "./privy-signer";
import type { Session } from "./use-session";

/** Owner: A5. Live-mode session backed by Privy (needs PrivyProvider above it). */
export function usePrivySession(): Session {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { ready: walletsReady, wallets } = useWallets();
  const { signMessage } = useSignMessage();
  const { signTransaction } = useSignTransaction();

  const active = useMemo(
    () => (authenticated ? pickActiveWallet(user, wallets) : null),
    [authenticated, user, wallets],
  );
  const signer = useMemo(
    () => (active ? createPrivySigner(active, { signMessage, signTransaction }, SOLANA_CHAIN) : null),
    [active, signMessage, signTransaction],
  );
  const openLogin = useCallback(() => login(), [login]);

  return {
    ready: ready && walletsReady,
    authenticated,
    wallet: active?.wallet.address ?? null,
    walletKind: active?.kind ?? null,
    login: openLogin,
    logout,
    signer,
  };
}
