"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { FeedEvent } from "@mulligan/schemas";
import { useDataSource } from "@/lib/data/data-source-context";
import { queryKeys } from "@/lib/query-keys";

/** Owner: A5. */

/** Global activity feed (opens, closes, mulligans, liquidations), newest first, kept live. */
export function useFeed(limit = 30) {
  const ds = useDataSource();
  const qc = useQueryClient();
  useEffect(
    () =>
      ds.subscribe(["feed"], (event) => {
        if (event.type !== "feed") return;
        qc.setQueryData<FeedEvent[]>(queryKeys.feed(limit), (prev = []) => [event.data, ...prev].slice(0, limit));
      }),
    [ds, qc, limit],
  );
  return useQuery({ queryKey: queryKeys.feed(limit), queryFn: () => ds.getFeed(limit) });
}

export function useLeaderboard() {
  const ds = useDataSource();
  return useQuery({ queryKey: queryKeys.leaderboard(), queryFn: () => ds.getLeaderboard(), staleTime: 30_000, refetchInterval: ds.mode === "live" ? 30_000 : false });
}
