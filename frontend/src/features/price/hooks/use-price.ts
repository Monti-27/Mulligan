"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { PriceTick } from "@mulligan/schemas";
import { useDataSource } from "@/lib/data/data-source-context";
import type { Resolution } from "@/lib/data/source";
import { queryKeys } from "@/lib/query-keys";

/** Owner: A5. */

export interface LivePrice {
  tick: PriceTick | null;
  /** Direction of the last change, for flash animations. */
  direction: "up" | "down" | "flat";
}

/** Latest oracle tick for a market, pushed over the stream. */
export function usePrice(symbol: string): LivePrice {
  const ds = useDataSource();
  const qc = useQueryClient();
  const [state, setState] = useState<LivePrice>(() => ({
    tick: qc.getQueryData<PriceTick>(queryKeys.price(symbol)) ?? null,
    direction: "flat",
  }));

  useEffect(() => {
    let previous = qc.getQueryData<PriceTick>(queryKeys.price(symbol))?.price;
    return ds.subscribe([`price:${symbol}`], (event) => {
      if (event.type !== "price" || event.data.symbol !== symbol) return;
      const prev = previous;
      previous = event.data.price;
      qc.setQueryData(queryKeys.price(symbol), event.data);
      setState({
        tick: event.data,
        direction: prev === undefined || prev === event.data.price ? "flat" : event.data.price > prev ? "up" : "down",
      });
    });
  }, [ds, qc, symbol]);

  if (state.tick?.symbol === symbol) return state;
  return { tick: qc.getQueryData<PriceTick>(queryKeys.price(symbol)) ?? null, direction: "flat" };
}

export function usePriceHistory(symbol: string, resolution: Resolution, refetchInterval?: number) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.history(symbol, resolution),
    queryFn: () => ds.getHistory(symbol, resolution),
    staleTime: 60_000,
    refetchInterval,
  });
}
