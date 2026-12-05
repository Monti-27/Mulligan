"use client";

import type { TxSigner } from "../data/source";
import { isLiveMode } from "../env";
import { usePaperSession } from "./paper-session";
import { useLiveSession } from "./session-context";

/**
 * Owner: A5. The only way components learn who is signed in and get a signer.
 * Live mode reads the Privy-backed session from context; paper mode uses a browser-local paper account.
 */
export interface Session {
  ready: boolean;
  authenticated: boolean;
  wallet: string | null;
  walletKind: "embedded" | "external" | null;
  /** Google / email / wallet sign-in. */
  login(): void;
  logout(): Promise<void>;
  signer: TxSigner | null;
}

/** Chosen once at module load: the mode is a build-time constant, so hook order never changes. */
const useSessionForMode: () => Session = isLiveMode ? useLiveSession : usePaperSession;

export function useSession(): Session {
  return useSessionForMode();
}
