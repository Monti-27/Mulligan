"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useDataSource } from "@/lib/data/data-source-context";
import { queryKeys } from "@/lib/query-keys";
import { useSession } from "@/lib/session/use-session";

/** Owner: A5. */

/** Balances and stats for a wallet (USDC, LP shares, faucet cooldown, mulligan stats). */
export function useUser(wallet: string | null) {
  const ds = useDataSource();
  const qc = useQueryClient();
  useEffect(() => {
    if (!wallet) return;
    // Confirmed or failed transactions change balances; refetch instead of waiting for the poll.
    return ds.subscribe([`positions:${wallet}`], (event) => {
      if (event.type !== "tx") return;
      void qc.invalidateQueries({ queryKey: queryKeys.user(wallet) });
      void qc.invalidateQueries({ queryKey: queryKeys.pool() });
    });
  }, [ds, qc, wallet]);
  return useQuery({
    queryKey: queryKeys.user(wallet ?? "none"),
    queryFn: () => ds.getUser(wallet as string),
    enabled: wallet !== null,
    refetchInterval: 10_000,
  });
}

export function useFaucet() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const { signer, wallet } = useSession();
  return useMutation({
    mutationFn: () => {
      if (!signer) throw new Error("Sign in first");
      return ds.faucet(signer);
    },
    onSuccess: () => {
      if (wallet) void qc.invalidateQueries({ queryKey: queryKeys.user(wallet) });
    },
  });
}
