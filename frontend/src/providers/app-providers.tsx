"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { isApiError } from "@/lib/api/api-error";
import { DataSourceProvider } from "@/lib/data/data-source-context";

/** Owner: A5. Wraps the app: Query cache + data source (+ Privy in live mode). */

/**
 * Privy is only ever loaded through this dynamic import. The literal process.env comparison
 * (same rule as lib/env.ts: unset means paper) lets Next fold it at build time, so a paper
 * build never evaluates live wiring.
 */
const LiveProviders =
  process.env.NEXT_PUBLIC_DATA_MODE === "live" ? lazy(() => import("./live-providers")) : null;

const MAX_RETRIES = 1;

/** Client errors (4xx: bad input, auth) will not change on retry; network and 5xx might. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
  return failureCount < MAX_RETRIES;
}

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: false, retry: shouldRetry } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      {LiveProviders ? (
        <Suspense fallback={null}>
          <LiveProviders>{children}</LiveProviders>
        </Suspense>
      ) : (
        <DataSourceProvider>{children}</DataSourceProvider>
      )}
    </QueryClientProvider>
  );
}
