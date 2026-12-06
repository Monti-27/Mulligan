"use client";

import type { LeaderboardEntry } from "@mulligan/schemas";
import { cn } from "@/components/ui/cn";
import { formatUsd, shortAddress } from "@/lib/format";
import { AccountAvatar } from "@/features/account/components/account-button";

export const LEADERBOARD_GRID = "grid-cols-[40px_minmax(0,1fr)_minmax(96px,auto)_56px] sm:grid-cols-[48px_minmax(0,1.4fr)_minmax(120px,1fr)_80px_80px_96px]";

/** Column names; rendered by the screen so it also sits above the loading and empty states. */
export function LeaderboardHead() {
  return (
    <div aria-hidden className={cn("sticky top-14 z-10 grid h-9 items-center gap-3 border-b border-border bg-bg px-4 text-[11px] text-faint lg:px-6", LEADERBOARD_GRID)}>
      <span>#</span>
      <span>Trader</span>
      <span className="text-right">Taken back</span>
      <span className="text-right">Mulligans</span>
      <span className="hidden text-right sm:block">Trades</span>
      <span className="hidden text-right sm:block">Mulligan rate</span>
    </div>
  );
}

export function LeaderboardTable({ entries, wallet }: { entries: LeaderboardEntry[]; wallet: string | null }) {
  return (
    <div role="table" aria-label="Most loss taken back" className="flex flex-col">
      {entries.map((e, i) => {
        const mine = e.owner === wallet;
        const rate = e.trades > 0 ? (e.mulligans / e.trades) * 100 : 0;
        return (
          <div
            role="row"
            key={e.owner}
            className={cn(
              "grid h-12 items-center gap-3 border-b border-border px-4 text-[13px] transition-colors hover:bg-white/[0.02] lg:px-6",
              LEADERBOARD_GRID,
              mine && "bg-white/[0.04]",
            )}
          >
            <span role="cell" className={cn("num text-muted", i < 3 && "text-text")}>
              {i + 1}
            </span>
            <span role="cell" className="flex min-w-0 items-center gap-2.5">
              <AccountAvatar address={e.owner} size={22} />
              <span className="num truncate font-mono text-[12.5px]">{shortAddress(e.owner, 5)}</span>
              {mine ? <span className="rounded-chip border border-border-strong px-1.5 py-px text-[10.5px] text-text">You</span> : null}
            </span>
            <span role="cell" className="num text-right text-mulligan">
              {formatUsd(e.totalRefunded)}
            </span>
            <span role="cell" className="num text-right">
              {e.mulligans}
            </span>
            <span role="cell" className="num hidden text-right text-muted sm:block">
              {e.trades}
            </span>
            <span role="cell" className="num hidden text-right text-muted sm:block">
              {rate.toFixed(0)}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
