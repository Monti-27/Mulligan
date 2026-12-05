"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { QuoteRequest } from "@mulligan/schemas";
import { useDataSource } from "@/lib/data/data-source-context";
import type { OpenInput } from "@/lib/data/source";
import { queryKeys } from "@/lib/query-keys";
import { useSession } from "@/lib/session/use-session";

/** Owner: A5. */

/** Live quote for the ticket. Pass null while the form is incomplete. */
export function useQuote(request: QuoteRequest | null) {
  const ds = useDataSource();
  return useQuery({
    queryKey: queryKeys.quote(JSON.stringify(request)),
    queryFn: () => ds.quote(request as QuoteRequest),
    enabled: request !== null,
    placeholderData: keepPreviousData,
    refetchInterval: 3_000,
  });
}

export function useOpenPosition() {
  const ds = useDataSource();
  const qc = useQueryClient();
  const { signer, wallet } = useSession();
  return useMutation({
    mutationFn: (input: OpenInput) => {
      if (!signer) throw new Error("Sign in to trade");
      return ds.open(input, signer);
    },
    onSuccess: () => {
      if (wallet) {
        void qc.invalidateQueries({ queryKey: queryKeys.positions(wallet) });
        void qc.invalidateQueries({ queryKey: queryKeys.user(wallet) });
      }
    },
  });
}
