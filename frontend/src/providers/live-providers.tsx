"use client";

import { PrivyProvider, getAccessToken } from "@privy-io/react-auth";
import { useState, type ReactNode } from "react";
import { DataSourceProvider } from "@/lib/data/data-source-context";
import { liveEnv } from "@/lib/env";
import { createPrivyConfig } from "@/lib/privy/privy-config";
import { usePrivySession } from "@/lib/session/privy-session";
import { LiveSessionContext } from "@/lib/session/session-context";

/**
 * Owner: A5. Everything that imports Privy hangs off this module, which app-providers loads
 * with a dynamic import in live mode only: Privy auth + wallets, the Privy-backed session,
 * and the live data source.
 */
export default function LiveProviders({ children }: { children: ReactNode }) {
  const [config] = useState(createPrivyConfig);
  return (
    <PrivyProvider appId={liveEnv.privyAppId} config={config}>
      <PrivySessionBridge>
        <DataSourceProvider getAccessToken={getAccessToken}>{children}</DataSourceProvider>
      </PrivySessionBridge>
    </PrivyProvider>
  );
}

function PrivySessionBridge({ children }: { children: ReactNode }) {
  const session = usePrivySession();
  return <LiveSessionContext.Provider value={session}>{children}</LiveSessionContext.Provider>;
}
