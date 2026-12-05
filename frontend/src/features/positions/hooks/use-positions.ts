"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Position } from "@mulligan/schemas";
import { pnlFor } from "@mulligan/sdk/math";
import { useDataSource } from "@/lib/data/data-source-context";
import type { CloseInput, PositionActionInput } from "@/lib/data/source";
import { queryKeys } from "@/lib/query-keys";
import { useSession } from "@/lib/session/use-session";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { usePrice } from "@/features/price/hooks/use-price";

/** Owner: A5. */

/** The owner's positions, kept live from the positions:<owner> stream channel. */
export function usePositions(owner: string | null) {
  const ds = useDataSource();
  const qc = useQueryClient();
  useEffect(() => {
    if (!owner) return;
    return ds.subscribe([`positions:${owner}`], (event) => {
      if (event.type !== "position") return;
      qc.setQueryData<Position[]>(queryKeys.positions(owner), (prev = []) => {
        const rest = prev.filter((p) => p.address !== event.data.address);
        return [event.data, ...rest].sort((a, b) => Number(b.nonce) - Number(a.nonce));
      });
      qc.setQueryData(queryKeys.position(event.data.address), event.data);
      void qc.invalidateQueries({ queryKey: queryKeys.user(owner) });
      // Open interest moves with fills and settlements.
      void qc.invalidateQueries({ queryKey: queryKeys.markets() });
    });
  }, [ds, qc, owner]);
  return useQuery({
    queryKey: queryKeys.positions(owner ?? "none"),
    queryFn: () => ds.getPositions(owner as string),
    enabled: owner !== null,
  });
}

export function usePosition(address: string) {
  const ds = useDataSource();
  return useQuery({ queryKey: queryKeys.position(address), queryFn: () => ds.getPosition(address) });
}

export interface UnrealizedPnl {
  markE8: bigint | null;
  /** USDC base units, signed. Null until the position has an entry and a mark price exists. */
  pnl: bigint | null;
  /** pnl / collateral in bps (return on margin). */
  roeBps: number | null;
}

/** Live unrealized P&L of an open position from the market's price stream (program math, profit cap included). */
export function useUnrealizedPnl(position: Position): UnrealizedPnl {
  const { tick } = usePrice(position.symbol);
  const { data } = useMarket(position.symbol);
  if (!tick || !position.entryPriceE8) return { markE8: tick ? BigInt(tick.priceE8) : null, pnl: null, roeBps: null };
  const mark = BigInt(tick.priceE8);
  const pnl = pnlFor(position.side, BigInt(position.sizeUsd), BigInt(position.entryPriceE8), mark, data?.market?.maxProfitBps);
  const collateral = BigInt(position.collateral);
  return { markE8: mark, pnl, roeBps: collateral > 0n ? Number((pnl * 10_000n) / collateral) : null };
}

function usePositionMutation<I>(run: (input: I) => Promise<unknown>) {
  const qc = useQueryClient();
  const { wallet } = useSession();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      if (wallet) void qc.invalidateQueries({ queryKey: queryKeys.user(wallet) });
    },
  });
}

export function useClosePosition() {
  const ds = useDataSource();
  const { signer } = useSession();
  return usePositionMutation((input: CloseInput) => {
    if (!signer) throw new Error("Sign in to trade");
    return ds.close(input, signer);
  });
}

export function useMulliganPosition() {
  const ds = useDataSource();
  const { signer } = useSession();
  return usePositionMutation((input: PositionActionInput) => {
    if (!signer) throw new Error("Sign in to trade");
    return ds.mulligan(input, signer);
  });
}

export function useCancelRequest() {
  const ds = useDataSource();
  const { signer } = useSession();
  return usePositionMutation((input: PositionActionInput) => {
    if (!signer) throw new Error("Sign in to trade");
    return ds.cancel(input, signer);
  });
}
