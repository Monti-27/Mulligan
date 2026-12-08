"use client";

import type { Position } from "@mulligan/schemas";
import { formatDateTime, minus } from "@/components/display";
import { cn } from "@/components/ui/cn";
import { formatLeverage, formatPrice, formatUsd } from "@/lib/format";
import { marketMeta } from "@/lib/markets/registry";
import { EmptyState } from "./positions-empty";

const STATUS: Record<string, { label: string; tone: string }> = {
  closed: { label: "Closed", tone: "text-muted" },
  mulliganed: { label: "Mulligan taken", tone: "text-text" },
  liquidated: { label: "Liquidated", tone: "text-down" },
  rejected: { label: "Rejected", tone: "text-muted" },
  cancelled: { label: "Cancelled", tone: "text-muted" },
};

const REJECT: Record<string, string> = { slippage: "price moved past slippage", size: "size limit", oi_cap: "open interest cap", utilization: "pool utilization" };

const GRID = "lg:grid-cols-[minmax(108px,1.3fr)_minmax(78px,1fr)_repeat(2,minmax(52px,0.8fr))_minmax(74px,1fr)_minmax(112px,1.2fr)_minmax(112px,1.2fr)]";
const COLUMNS = ["Market", "Size", "Entry", "Exit", "P&L", "Mulligan", "Status"];

function Cell({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="text-[11px] text-faint lg:sr-only">{label}</span>
      <span className="num truncate text-[13px]">{children}</span>
    </div>
  );
}

export function PositionHistory({ positions }: { positions: Position[] }) {
  if (positions.length === 0) return <EmptyState title="No history yet" body="Closed, taken back and liquidated trades land here, along with what each mulligan refunded." />;
  return (
    <div className="flex flex-col lg:min-w-[740px]">
      <div aria-hidden className={cn("sticky top-0 z-10 hidden h-8 items-center gap-x-3 border-b border-border bg-surface px-4 text-[11.5px] text-faint lg:grid", GRID)}>
        {COLUMNS.map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </div>
      <div role="list" aria-label="Trade history" className="flex flex-col gap-2 p-2 lg:gap-0 lg:p-0">
        {positions.map((p) => {
          const status = STATUS[p.status] ?? { label: p.status, tone: "text-muted" };
          const pnl = BigInt(p.pnl);
          const refund = BigInt(p.refund);
          const settled = p.status === "closed" || p.status === "mulliganed" || p.status === "liquidated";
          return (
            <div
              role="listitem"
              key={p.address}
              className={cn("grid grid-cols-4 gap-3 rounded-control p-3 hairline lg:h-[52px] lg:items-center lg:gap-x-3 lg:rounded-none lg:border-0 lg:border-b lg:border-border lg:px-4 lg:py-0 lg:hover:bg-white/[0.025]", GRID)}
            >
              <div className="col-span-2 flex flex-col leading-tight lg:col-span-1">
                <span className="text-[13px] font-medium">{marketMeta(p.symbol)?.ticker ?? `${p.symbol}-PERP`}</span>
                <span className={cn("text-[11.5px]", p.side === "long" ? "text-up" : "text-down")}>
                  {p.side === "long" ? "Long" : "Short"} <span className="num">{formatLeverage(p.leverageX10)}</span>
                </span>
              </div>
              <Cell label="Size" className="max-lg:order-3">{formatUsd(p.sizeUsd)}</Cell>
              <Cell label="Entry" className="max-lg:order-3">{p.entryPriceE8 ? formatPrice(p.entryPriceE8) : "–"}</Cell>
              <Cell label="Exit" className="max-lg:order-3">{p.exitPriceE8 ? formatPrice(p.exitPriceE8) : "–"}</Cell>
              <Cell label="P&L" className="max-lg:order-3">
                {settled ? <span className={pnl > 0n ? "text-up" : pnl < 0n ? "text-down" : ""}>{minus(formatUsd(pnl, { signed: true }))}</span> : "–"}
              </Cell>
              <Cell label="Mulligan" className="max-lg:order-4 max-lg:col-span-2">
                {refund > 0n ? (
                  <span className="text-text">{formatUsd(refund)} refunded</span>
                ) : p.status === "mulliganed" ? (
                  <span className="font-sans text-muted">Taken, no loss</span>
                ) : p.mulliganWindowSeconds ? (
                  <span className="font-sans text-muted">Not used</span>
                ) : (
                  <span className="text-faint">–</span>
                )}
              </Cell>
              <Cell label="Status" className="max-lg:order-2 max-lg:col-span-2 max-lg:items-end max-lg:text-right">
                <span className={cn("font-sans", status.tone)}>{status.label}</span>
                <span className="block text-[11px] text-muted">
                  {p.rejectReason ? REJECT[p.rejectReason] : p.closedAt ? formatDateTime(p.closedAt) : ""}
                </span>
              </Cell>
            </div>
          );
        })}
      </div>
    </div>
  );
}
