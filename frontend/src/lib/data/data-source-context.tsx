"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createApiClient } from "../api/api-client";
import { liveEnv } from "../env";
import { lazyDataSource } from "./lazy-source";
import { LiveDataSource } from "./live/live-source";
import { CoinbaseFeed } from "../market-data/coinbase";
import { marketMeta } from "../markets/registry";
import { paperAccountId } from "./paper/paper-account";
import { PaperDataSource } from "./paper/paper-source";
import { browserStorage } from "./paper/paper-state";
import type { DataSource } from "./source";

/**
 * Owner: A5. Creates the data source once per browser session. Paper mode renders it with no
 * props; the live providers pass the Privy access-token getter, which selects LiveDataSource.
 */

const DataSourceContext = createContext<DataSource | null>(null);

type AccessTokenGetter = () => Promise<string | null>;

function createDataSource(getAccessToken: AccessTokenGetter | undefined): DataSource {
  if (!getAccessToken) {
    return new PaperDataSource({
      feedFor: (symbol) => {
        const meta = marketMeta(symbol);
        return meta ? new CoinbaseFeed(meta.referenceFeed.product) : null;
      },
      storage: browserStorage,
      account: paperAccountId,
    });
  }
  const api = createApiClient({ baseUrl: liveEnv.apiUrl, getAccessToken });
  return new LiveDataSource({ api, apiUrl: liveEnv.apiUrl });
}

export function DataSourceProvider({ children, getAccessToken }: { children: ReactNode; getAccessToken?: AccessTokenGetter }) {
  // Never construct the real source during render: the proxy builds it on first use (browser only).
  const [source] = useState<DataSource>(() =>
    lazyDataSource(getAccessToken ? "live" : "paper", () => createDataSource(getAccessToken)),
  );
  return <DataSourceContext.Provider value={source}>{children}</DataSourceContext.Provider>;
}

export function useDataSource(): DataSource {
  const source = useContext(DataSourceContext);
  if (!source) throw new Error("useDataSource must be used inside DataSourceProvider");
  return source;
}
