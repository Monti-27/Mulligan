"use client";

import { useQuery } from "@tanstack/react-query";
import { useDataSource } from "@/lib/data/data-source-context";
import { queryKeys } from "@/lib/query-keys";

/** Owner: A5. Signatures are part of the UI contract; keep them stable. */

export function useMarkets() {
  const ds = useDataSource();
  return useQuery({ queryKey: queryKeys.markets(), queryFn: () => ds.getMarkets(), staleTime: 15_000, refetchInterval: 15_000 });
}

/** One market plus the public config. `data.market` is undefined if the symbol is unknown. */
export function useMarket(symbol: string) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.markets(),
    queryFn: () => ds.getMarkets(),
    staleTime: 15_000,
    select: (d) => ({ market: d.markets.find((m) => m.symbol === symbol), config: d.config }),
  });
}
