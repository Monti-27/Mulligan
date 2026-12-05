"use client";

import { createContext, useContext } from "react";
import type { Session } from "./use-session";

/**
 * Owner: A5. Live-mode session, provided by the lazily loaded live providers (the only code
 * that imports Privy). Kept Privy-free so paper mode never loads Privy.
 */
export const LiveSessionContext = createContext<Session | null>(null);

export function useLiveSession(): Session {
  const session = useContext(LiveSessionContext);
  if (!session) throw new Error("useSession needs the live providers in live mode");
  return session;
}
