"use client";

import type { Position } from "@mulligan/schemas";
import { Check, X } from "@/components/ui/icons";
import Link from "next/link";
import { formatWindow } from "@/components/display";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { formatLeverage, formatPrice, formatUsd } from "@/lib/format";
import { ShareButton } from "./share-button";

/** Back face of a position after an mulligan: "Mulliganed. $18.40 back". */
export function ReceiptFace({ position, onDismiss, className }: { position: Position; onDismiss: () => void; className?: string }) {
  const refund = BigInt(position.refund);
  const pnl = BigInt(position.pnl);
  const headline =
    refund > 0n ? (
      <>
        <span className="num">{formatUsd(refund)}</span> back
      </>
    ) : pnl > 0n ? (
      <>
        Kept <span className="num">{formatUsd(pnl, { signed: true })}</span> profit
      </>
    ) : pnl === 0n ? (
      "Closed flat"
    ) : (
      "Closed"
    );
  const capped = refund > 0n && refund < -pnl;
  const shareText = refund > 0n ? `Mulligan taken. ${formatUsd(refund)} back on a ${position.side} ${position.symbol} trade.` : `Mulligan taken.`;
  return (
    <div
      className={cn(
        "hatch relative flex flex-col gap-3 overflow-hidden rounded-control bg-mulligan/[0.04] p-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-mulligan)_35%,transparent)] lg:flex-row lg:items-center lg:gap-5 lg:px-4 lg:py-2.5",
        className,
      )}
      data-testid="mulligan-receipt"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-mulligan text-on-accent">
          <Check aria-hidden className="size-4" strokeWidth={3} />
        </span>
        <div className="flex flex-col leading-tight">
          <span className="text-[12px] text-mulligan">{pnl >= 0n ? "Mulligan taken, no loss." : "Mulligan taken."}</span>
          <span className="text-[18px] font-semibold tracking-[-0.02em] text-text">{headline}</span>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-1 text-[11.5px] lg:flex lg:flex-1 lg:items-center lg:gap-6">
        <div className="flex flex-col">
          <dt className="text-muted">Trade</dt>
          <dd className="num text-text">
            {position.side === "long" ? "Long" : "Short"} {formatLeverage(position.leverageX10)} · {formatUsd(position.sizeUsd, { compact: true })}
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-muted">Entry → mulligan</dt>
          <dd className="num text-text">
            {position.entryPriceE8 ? formatPrice(position.entryPriceE8) : "–"} → {position.exitPriceE8 ? formatPrice(position.exitPriceE8) : "–"}
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-muted">{pnl < 0n ? "Loss refunded" : "Refund"}</dt>
          <dd className="num text-text">
            {pnl < 0n ? (
              <>
                {formatUsd(refund)}
                {capped ? <span className="font-sans text-muted"> of {formatUsd(-pnl)}</span> : null}
              </>
            ) : (
              <span className="font-sans">Not needed</span>
            )}
            {position.mulliganWindowSeconds ? <span className="font-sans text-muted"> · {formatWindow(position.mulliganWindowSeconds)}</span> : null}
          </dd>
        </div>
      </dl>
      <div className="flex items-center gap-1.5">
        <ShareButton address={position.address} text={shareText} size="xs" variant="mulligan" />
        <Button asChild size="xs" variant="ghost">
          <Link href={`/receipt/${position.address}`}>Receipt</Link>
        </Button>
        <Button size="icon" variant="ghost" className="ml-auto size-7 lg:ml-0" onClick={onDismiss} aria-label="Dismiss receipt">
          <X aria-hidden className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
