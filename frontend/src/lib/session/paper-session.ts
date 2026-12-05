"use client";

import { useMemo, useSyncExternalStore } from "react";
import { paperSession } from "../data/paper/paper-account";
import type { TxSigner } from "../data/source";
import type { Session } from "./use-session";

/** Paper-mode session: "Start paper trading" opens this browser's paper account. No keys, nothing signed. */
export function usePaperSession(): Session {
  const snap = useSyncExternalStore(paperSession.subscribe, paperSession.getSnapshot, paperSession.getServerSnapshot);
  const signer = useMemo<TxSigner | null>(
    () =>
      snap.account
        ? {
            wallet: snap.account,
            kind: "embedded",
            signMessage: async () => new Uint8Array(64),
            signTransaction: async (tx) => tx,
          }
        : null,
    [snap.account],
  );
  return {
    ready: true,
    authenticated: snap.authenticated,
    wallet: snap.account,
    walletKind: snap.account ? "embedded" : null,
    login: () => paperSession.login(),
    logout: async () => paperSession.logout(),
    signer,
  };
}
