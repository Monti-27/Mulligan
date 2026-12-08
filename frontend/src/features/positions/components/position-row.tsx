"use client";

import { PriceFlow, UsdFlow } from "@/components/ui/animated-number";
import type { Position } from "@mulligan/schemas";
import type { ReactNode } from "react";
import { minus } from "@/components/display";
import { cn } from "@/components/ui/cn";
import { TokenIcon } from "@/components/ui/token-icon";
import { useUnrealizedPnl } from "@/features/positions/hooks/use-positions";
import { marketMeta } from "@/lib/markets/registry";
import { formatLeverage, formatUsd, priceFromE8, usdFromBase } from "@/lib/format";
import { CloseButton } from "./close-button";
import { MulliganButton } from "./mulligan-button";
import { MulliganWindow } from "./mulligan-window";
import { PendingBar } from "./pending-bar";
import { LivePnl } from "./pnl-text";

/** Shared column template: a table row on desktop; below lg the same cells form a card. */
export const POSITION_GRID =
  "lg:grid-cols-[minmax(108px,1.3fr)_minmax(78px,1fr)_repeat(3,minmax(52px,0.8fr))_minmax(74px,1fr)_minmax(60px,0.8fr)_minmax(146px,auto)]";
export const POSITION_COLUMNS = ["Market", "Size", "Entry", "Mark", "Liq. price", "P&L (ROE)", "Mulligan", ""];
export const POSITION_MIN_WIDTH = "lg:min-w-[740px]";

const PENDING_LABEL: Partial<Record<Position["status"], string>> = {
  pending_open: "Opening",
  pending_close: "Closing",
  pending_mulligan: "Taking mulligan",
};

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="text-[11px] text-faint lg:sr-only">{label}</span>
      {children}
    </div>
  );
}

const price = (e8: string | null) => (e8 ? <span className="num text-[13px]"><PriceFlow e8={e8} /></span> : <span className="num text-[13px] text-faint">–</span>);

interface Props {
  position: Position;
  selected?: boolean;
  onSelect?: () => void;
  /** Replaces the live P&L (used while a mulligan settles). */
  pnlSlot?: ReactNode;
  /** Set once the mulligan has filled: the row shows the outcome in place of its actions. */
  settled?: { pnl: bigint; refund: bigint };
}

export function PositionRow({ position, selected = false, onSelect, pnlSlot, settled }: Props) {
  const { markE8 } = useUnrealizedPnl(position);
  const pending = PENDING_LABEL[position.status];
  const long = position.side === "long";
  const meta = marketMeta(position.symbol);
  const baseSize = position.entryPriceE8 ? usdFromBase(position.sizeUsd) / priceFromE8(position.entryPriceE8) : null;

  return (
    <div
      className={cn(
        "relative grid grid-cols-4 gap-x-3 gap-y-3 rounded-control bg-white/[0.02] p-3.5 hairline transition-colors duration-150",
        "lg:h-[52px] lg:items-center lg:gap-x-3 lg:gap-y-0 lg:rounded-none lg:border-0 lg:border-b lg:border-border lg:bg-transparent lg:px-4 lg:py-0 lg:hover:bg-white/[0.025]",
        POSITION_GRID,
        selected && "lg:bg-white/[0.025]",
      )}
      data-testid="position-row"
    >
      <div className="order-1 col-span-2 flex min-w-0 lg:order-none lg:col-span-1">
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`Show ${position.symbol} ${position.side} on chart`}
          className="flex min-w-0 items-center gap-2.5 rounded-chip text-left"
        >
          <TokenIcon asset={meta?.base} size={22} />
          <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span className="truncate text-[13px] font-medium text-text">{meta?.ticker ?? `${position.symbol}-PERP`}</span>
            <span className="flex items-center gap-1.5 text-[11.5px]">
              <span className={long ? "text-up" : "text-down"}>
                {long ? "Long" : "Short"} <span className="num">{formatLeverage(position.leverageX10)}</span>
              </span>
              {pending ? <span className="text-muted">{pending}</span> : null}
            </span>
          </span>
        </button>
      </div>
      <Cell label="Size" className="order-3 lg:order-none">
        <span className="num text-[13px]"><UsdFlow units={position.sizeUsd} /></span>
        {baseSize !== null ? (
          <span className="num hidden text-[11.5px] text-muted lg:block">
            {baseSize.toLocaleString("en-US", { maximumFractionDigits: baseSize < 1 ? 5 : 3 })} {position.symbol}
          </span>
        ) : null}
      </Cell>
      <Cell label="Entry" className="order-3 lg:order-none">
        {price(position.entryPriceE8)}
      </Cell>
      <Cell label="Mark" className="order-3 lg:order-none">
        {price(markE8 !== null ? String(markE8) : null)}
      </Cell>
      <Cell label="Liq. price" className="order-3 lg:order-none">
        {price(settled ? null : position.liquidationPriceE8)}
      </Cell>
      <Cell label="P&L (ROE)" className="order-2 col-span-2 items-end text-right lg:order-none lg:col-span-1 lg:items-start lg:text-left">
        {pnlSlot ?? (position.status === "pending_open" ? <span className="text-[12.5px] text-muted">Waiting for fill</span> : <LivePnl position={position} />)}
      </Cell>
      <Cell label="Mulligan" className="order-3 lg:order-none">
        <MulliganWindow position={position} taken={Boolean(settled)} />
      </Cell>
      <div className="order-4 col-span-4 flex items-center justify-end gap-1.5 lg:order-none lg:col-span-1">
        {settled ? (
          <span className="flex flex-col items-end leading-tight" data-testid="mulligan-outcome">
            <span className="text-[11.5px] text-muted">{settled.pnl < 0n ? "Refunded" : "Refund"}</span>
            <span className={cn("text-[13px]", settled.pnl < 0n ? "num text-text" : "text-muted")}>
              {settled.pnl < 0n ? minus(formatUsd(settled.refund, { signed: true })) : "Not needed"}
            </span>
          </span>
        ) : (
          <>
            <MulliganButton position={position} className="max-lg:h-10 max-lg:flex-1" />
            <CloseButton position={position} className="max-lg:h-10 max-lg:flex-1" />
          </>
        )}
      </div>
      {pending ? <PendingBar tone={position.status === "pending_mulligan" ? "mulligan" : "neutral"} className="max-lg:inset-x-3" /> : null}
    </div>
  );
}
