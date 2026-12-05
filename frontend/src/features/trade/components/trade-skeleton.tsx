import { Skeleton } from "@/components/ui/skeleton";

export function TradeSkeleton() {
  return (
    <div aria-busy className="trade-terminal">
      <div className="exchange-workspace">
        <div className="terminal-panel market-rail p-3"><Skeleton className="h-5 w-20" /></div>
        <div className="terminal-panel exchange-chart p-3"><Skeleton className="h-6 w-32" /><Skeleton className="mt-5 min-h-40 flex-1" /></div>
        <div className="terminal-panel candle-tape p-3"><Skeleton className="h-5 w-24" /></div>
        <div className="terminal-panel exchange-positions p-3"><Skeleton className="h-5 w-32" /></div>
        <div className="exchange-order"><div className="terminal-panel order-entry p-3"><Skeleton className="h-10" /><Skeleton className="mt-4 h-12" /></div></div>
      </div>
    </div>
  );
}
