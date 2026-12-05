"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useDataSource } from "@/lib/data/data-source-context";
import { queryKeys } from "@/lib/query-keys";
import { useSession } from "@/lib/session/use-session";

/** Owner: A5. */

export function usePool() {
  const ds = useDataSource();
  const qc = useQueryClient();
  useEffect(
    () =>
      ds.subscribe(["pool"], (event) => {
        if (event.type === "pool") qc.setQueryData(queryKeys.pool(), event.data);
      }),
    [ds, qc],
  );
  return useQuery({ queryKey: queryKeys.pool(), queryFn: () => ds.getPool(), refetchInterval: 30_000 });
}

function useLpMutation(kind: "deposit" | "withdraw") {
  const ds = useDataSource();
  const qc = useQueryClient();
  const { signer, wallet } = useSession();
  return useMutation({
    mutationFn: (amount: string) => {
      if (!signer) throw new Error("Sign in first");
      return kind === "deposit" ? ds.lpDeposit(amount, signer) : ds.lpWithdraw(amount, signer);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.pool() });
      if (wallet) void qc.invalidateQueries({ queryKey: queryKeys.user(wallet) });
    },
  });
}

/** Mutation input: USDC amount in base units. */
export const useLpDeposit = () => useLpMutation("deposit");
/** Mutation input: LP shares in base units. */
export const useLpWithdraw = () => useLpMutation("withdraw");
