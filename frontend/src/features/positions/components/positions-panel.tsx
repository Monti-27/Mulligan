"use client";

import type { Position } from "@mulligan/schemas";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { TabCount, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUser } from "@/features/account/hooks/use-account";
import { usePositions } from "@/features/positions/hooks/use-positions";
import { useSession } from "@/lib/session/use-session";
import { OpenPositions } from "./open-positions";
import { PositionHistory } from "./position-history";
import { POSITION_GRID, POSITION_MIN_WIDTH } from "./position-row";
import { usePositionUi } from "./position-ui-store";
import { useMulliganMoments } from "./use-mulligan-moments";

const LIVE: Position["status"][] = ["pending_open", "open", "pending_close", "pending_mulligan"];

/** Table-shaped placeholder: the real header, then rows with a bar in every column. */
function ListSkeleton() {
  const widths = ["w-24", "w-16", "w-12", "w-12", "w-12", "w-16", "w-12", "w-24"];
  return (
    <div className={cn("flex flex-col", POSITION_MIN_WIDTH)} aria-busy>
      {[0, 1, 2].map((r) => (
        <div key={r} className={cn("grid h-[52px] grid-cols-4 items-center gap-x-3 border-b border-border px-4", POSITION_GRID)}>
          {widths.map((w, i) => (
            <Skeleton key={i} className={cn("h-3", w, i > 3 && "max-lg:hidden")} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PositionsPanel({ symbol, className }: { symbol: string; className?: string }) {
  const { wallet } = useSession();
  const positions = usePositions(wallet);
  const user = useUser(wallet);
  const moments = usePositionUi((s) => s.moments);
  useMulliganMoments(positions.data);

  const all = (positions.data ?? []).filter((p) => p.symbol === symbol);
  const open = all.filter((p) => LIVE.includes(p.status) || moments[p.address]);
  const history = all.filter((p) => !LIVE.includes(p.status));
  const balance = user.data ? BigInt(user.data.usdcBalance) : null;
  const loading = wallet !== null && positions.isPending;

  return (
    <section className={cn("flex min-h-0 flex-col", className)}>
      <Tabs defaultValue="open" className="flex min-h-0 flex-1 flex-col">
        <TabsList aria-label="Positions" className="positions-tabs shrink-0">
          <TabsTrigger value="open">
            Positions {wallet ? <TabCount>{open.filter((p) => LIVE.includes(p.status)).length}</TabCount> : null}
          </TabsTrigger>
          <TabsTrigger value="history">
            History {wallet ? <TabCount>{history.length}</TabCount> : null}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="open" className="min-h-0 flex-1 overflow-auto outline-none">
          {loading ? <ListSkeleton /> : <OpenPositions positions={open} balance={balance} />}
        </TabsContent>
        <TabsContent value="history" className="min-h-0 flex-1 overflow-auto outline-none">
          {loading ? <ListSkeleton /> : wallet ? <PositionHistory positions={history} /> : <OpenPositions positions={[]} balance={null} />}
        </TabsContent>
      </Tabs>
    </section>
  );
}
