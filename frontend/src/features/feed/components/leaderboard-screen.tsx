"use client";

import { AnimatedNumber, UsdFlow } from "@/components/ui/animated-number";
import { PageHeader } from "@/components/shell/page-header";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/features/account/hooks/use-account";
import { useLeaderboard } from "@/features/feed/hooks/use-feed";
import { EmptyState } from "@/features/positions/components/positions-empty";
import { shortAddress } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { LEADERBOARD_GRID, LeaderboardHead, LeaderboardTable } from "./leaderboard-table";
import { AccountAvatar } from "@/features/account/components/account-button";
import { isLiveMode } from "@/lib/env";

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 bg-bg px-4 py-5 lg:px-6">
      <span className="text-[12px] text-muted">{label}</span>
      <span className="num flex h-7 items-center text-[22px] leading-none font-medium tracking-[-0.03em]">{children}</span>
    </div>
  );
}

function YourStats() {
  const { wallet } = useSession();
  const { data } = useUser(wallet);
  if (!wallet) return null;
  return (
    <div className="grid grid-cols-2 gap-px border-b border-border bg-border md:grid-cols-4">
      <div className="flex items-center gap-3 bg-bg px-4 py-5 lg:px-6">
        <AccountAvatar address={wallet} size={30} />
        <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
          <span className="text-[13.5px] font-medium">You</span>
          <span className="num truncate font-mono text-[11.5px] text-faint">{isLiveMode ? shortAddress(wallet, 5) : "Paper account"}</span>
        </span>
      </div>
      <Cell label="Taken back">{data ? <span className="text-mulligan"><UsdFlow units={data.totalRefunded} /></span> : <Skeleton className="h-5 w-24" />}</Cell>
      <Cell label="Mulligans">{data ? <AnimatedNumber value={data.mulligans} /> : <Skeleton className="h-5 w-10" />}</Cell>
      <Cell label="Trades">{data ? <AnimatedNumber value={data.trades} /> : <Skeleton className="h-5 w-10" />}</Cell>
    </div>
  );
}

/** The table's own columns, shimmering, so the rows land where the bars were. */
function TableSkeleton() {
  return (
    <div className="flex flex-col" aria-busy>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={cn("grid h-12 items-center gap-3 border-b border-border px-4 lg:px-6", LEADERBOARD_GRID)}>
          <Skeleton className="h-3 w-4" />
          <span className="flex items-center gap-2.5">
            <Skeleton className="size-[22px] rounded-full" />
            <Skeleton className="h-3 w-24" />
          </span>
          <Skeleton className="ml-auto h-3 w-16" />
          <Skeleton className="ml-auto h-3 w-6" />
          <Skeleton className="ml-auto h-3 w-6 max-sm:hidden" />
          <Skeleton className="ml-auto h-3 w-8 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

export function LeaderboardScreen() {
  const { wallet } = useSession();
  const { data, isPending, isError, error } = useLeaderboard();
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col border-border lg:border-x">
      <PageHeader title="Leaderboard">The top 50 wallets that have used a mulligan, ranked by total refunds. The live table updates every 30 seconds.</PageHeader>
      <YourStats />
      <LeaderboardHead />
      {isPending ? (
        <TableSkeleton />
      ) : isError ? (
        <EmptyState title="Could not load the leaderboard" body={error.message} />
      ) : data.length === 0 ? (
        <EmptyState
          title={isLiveMode ? "No mulligans yet" : "The leaderboard is on-chain only"}
          body={
            isLiveMode
              ? "The first trader to take back a loss takes the top spot."
              : "It ranks real mulligans from the devnet program, so paper trades never appear here. Your paper stats are above."
          }
        />
      ) : (
        <LeaderboardTable entries={data} wallet={wallet} />
      )}
    </div>
  );
}
