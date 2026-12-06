"use client";

import type { Position } from "@mulligan/schemas";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { TokenIcon } from "@/components/ui/token-icon";
import { useUnrealizedPnl } from "@/features/positions/hooks/use-positions";
import { marketMeta } from "@/lib/markets/registry";
import { formatLeverage, formatPrice, formatUsd, priceFromE8, usdFromBase } from "@/lib/format";
import { CloseButton } from "./close-button";
import { PendingBar } from "./pending-bar";
import { LivePnl } from "./pnl-text";
import { MulliganButton } from "./mulligan-button";

/** Shared column template: desktop table row; below lg the same cells form a card. */
export const POSITION_GRID =
  "lg:grid-cols-[minmax(106px,1.3fr)_minmax(74px,1fr)_repeat(3,minmax(58px,0.8fr))_minmax(78px,1fr)_minmax(132px,auto)_minmax(58px,auto)]";

const PENDING_LABEL: Partial<Record<Position["status"], string>> = {
  pending_open: "Opening…",
  pending_close: "Closing…",
  pending_mulligan: "Taking mulligan…",
};

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="eyebrow lg:sr-only">{label}</span>
      {children}
    </div>
  );
}

const price = (e8: string | null) => (e8 ? <span className="num text-[13px]">{formatPrice(e8)}</span> : <span className="num text-faint">–</span>);

interface Props {
  position: Position;
  selected?: boolean;
  onSelect?: () => void;
  /** Replaces the live P&L (used by the mulligan moment). */
  pnlSlot?: ReactNode;
  mulliganDone?: boolean;
}

export function PositionRow({ position, selected = false, onSelect, pnlSlot, mulliganDone = false }: Props) {
  const { markE8 } = useUnrealizedPnl(position);
  const pending = PENDING_LABEL[position.status];
  const long = position.side === "long";
  const baseSize = position.entryPriceE8 ? usdFromBase(position.sizeUsd) / priceFromE8(position.entryPriceE8) : null;

  return (
    <div
      className={cn(
        "relative grid grid-cols-4 gap-x-3 gap-y-3 rounded-card bg-white/[0.02] p-3.5 hairline transition-colors duration-150",
        "lg:h-12 lg:items-center lg:gap-3 lg:rounded-none lg:border-0 lg:border-b lg:border-border lg:bg-transparent lg:px-4 lg:py-0 lg:hover:bg-white/[0.02]",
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
          <span aria-hidden className={cn("h-7 w-[2px] shrink-0", long ? "bg-up" : "bg-down")} />
          <TokenIcon asset={marketMeta(position.symbol)?.base} size={20} />
          <span className="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span className="truncate text-[13.5px] font-medium">{marketMeta(position.symbol)?.ticker ?? `${position.symbol}-PERP`}</span>
            <span className="flex items-center gap-1.5 text-[11.5px]">
              <span className={long ? "text-up" : "text-down"}>
                {long ? "Long" : "Short"} <span className="num">{formatLeverage(position.leverageX10)}</span>
              </span>
              {pending ? <span className={position.status === "pending_mulligan" ? "text-mulligan" : "text-muted"}>{pending}</span> : null}
            </span>
          </span>
        </button>
      </div>
      <Cell label="Size" className="order-3 lg:order-none">
        <span className="num text-[13px]">{formatUsd(position.sizeUsd)}</span>
        <span className="num hidden text-[11.5px] text-muted lg:block">
          {baseSize !== null ? `${baseSize.toLocaleString("en-US", { maximumFractionDigits: 3 })} ${position.symbol}` : `${formatUsd(position.collateral)} margin`}
        </span>
      </Cell>
      <Cell label="Entry" className="order-3 lg:order-none">
        {price(position.entryPriceE8)}
      </Cell>
      <Cell label="Mark" className="order-3 lg:order-none">
        {price(markE8 !== null ? String(markE8) : null)}
      </Cell>
      <Cell label="Liq. price" className="order-3 lg:order-none">
        {price(position.liquidationPriceE8)}
      </Cell>
      <Cell label="P&L" className="order-2 col-span-2 items-end text-right lg:order-none lg:col-span-1 lg:items-start lg:text-left">
        {pnlSlot ?? (position.status === "pending_open" ? <span className="text-[12px] text-muted">Waiting for fill</span> : <LivePnl position={position} />)}
      </Cell>
      <div className="order-4 col-span-3 flex items-center lg:order-none lg:col-span-1">
        <MulliganButton position={position} done={mulliganDone} className="max-lg:h-10 max-lg:w-full" />
      </div>
      <div className="order-4 flex items-center justify-end lg:order-none">
        {mulliganDone ? null : <CloseButton position={position} className="max-lg:h-10 max-lg:w-full" />}
      </div>
      {pending ? <PendingBar tone={position.status === "pending_mulligan" ? "mulligan" : "neutral"} className="max-lg:inset-x-3" /> : null}
    </div>
  );
}
