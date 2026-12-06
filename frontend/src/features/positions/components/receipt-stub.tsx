"use client";

import type { Position } from "@mulligan/schemas";
import { MulliganIcon } from "@/components/ui/icons";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { formatCountdown, formatLeverage, formatPrice, formatUsd, shortAddress } from "@/lib/format";
import { formatDateTime, formatWindow, minus } from "@/components/display";
import { Button } from "@/components/ui/button";
import { ShareButton } from "./share-button";

const NOTCH_Y = 188;
const NOTCH_R = 11;

/** Semicircle cut-outs on both edges at the perforation line. */
const notchMask: CSSProperties = {
  maskImage: `radial-gradient(circle at left ${NOTCH_Y}px, transparent ${NOTCH_R}px, black ${NOTCH_R + 0.5}px), radial-gradient(circle at right ${NOTCH_Y}px, transparent ${NOTCH_R}px, black ${NOTCH_R + 0.5}px)`,
  maskSize: "51% 100%",
  maskPosition: "left, right",
  maskRepeat: "no-repeat",
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="num text-right text-[13px]">{children}</dd>
    </div>
  );
}

export function ReceiptStub({ position }: { position: Position }) {
  const refund = BigInt(position.refund);
  const pnl = BigInt(position.pnl);
  const mulliganed = position.status === "mulliganed" || (position.status === "liquidated" && refund > 0n);
  const usedS = position.closedAt !== null && position.openedAt !== null ? position.closedAt - position.openedAt : null;
  const side = position.side === "long" ? "Long" : "Short";
  const shareText = refund > 0n ? `Mulligan taken. ${formatUsd(refund)} back on a ${position.side} ${position.symbol} trade.` : "My Mulligan receipt";

  return (
    <article className="relative w-full max-w-[420px] rounded-card bg-surface shadow-2xl shadow-black/50 hairline" style={notchMask} data-testid="receipt-stub">
      <header className="flex h-[188px] flex-col px-6 pt-5 pb-6">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-chip bg-mulligan text-on-accent">
              <MulliganIcon aria-hidden className="size-3.5" strokeWidth={2.6} />
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em]">Mulligan</span>
          </span>
          <span className="text-[11.5px] text-muted">Receipt</span>
        </div>
        <div className="mt-auto flex flex-col gap-1">
          <span className={mulliganed ? "text-[13px] text-mulligan" : "text-[13px] text-muted"}>{mulliganed ? "Mulligan taken." : "Settled."}</span>
          <span className="text-[40px] leading-none font-semibold tracking-[-0.035em]">
            <span className="num">{mulliganed ? formatUsd(refund) : minus(formatUsd(pnl, { signed: true }))}</span>
            {mulliganed ? <span className="ml-2.5 tracking-[-0.03em]">back</span> : null}
          </span>
          <span className="mt-1.5 text-[12.5px] text-muted">
            {side} {position.symbol}-PERP · <span className="num">{formatLeverage(position.leverageX10)}</span> · <span className="num">{formatUsd(position.sizeUsd)}</span>
          </span>
        </div>
      </header>
      <div aria-hidden className="mx-5 border-t border-dashed border-border-strong" />
      <dl className="px-6 pt-3 pb-4">
        <Row label="Entry price">{position.entryPriceE8 ? `$${formatPrice(position.entryPriceE8)}` : "–"}</Row>
        <Row label={mulliganed ? "Mulligan price" : "Exit price"}>{position.exitPriceE8 ? `$${formatPrice(position.exitPriceE8)}` : "–"}</Row>
        <Row label="Trade P&L">{minus(formatUsd(pnl, { signed: true }))}</Row>
        <Row label="Refund">
          <span className={refund > 0n ? "text-mulligan" : undefined}>{formatUsd(refund)}</span>
        </Row>
        <Row label="Mulligan price paid">{formatUsd(position.mulliganPremium)}</Row>
        <Row label="Window">
          <span className="font-sans">{position.mulliganWindowSeconds ? formatWindow(position.mulliganWindowSeconds) : "None"}</span>
          {mulliganed && usedS !== null ? (
            <span className="text-muted">
              <span className="font-sans"> · used </span>
              {formatCountdown(usedS)}
            </span>
          ) : null}
        </Row>
        <Row label="Settled">{position.closedAt ? formatDateTime(position.closedAt) : "–"}</Row>
        <Row label="Position">{shortAddress(position.address, 6)}</Row>
      </dl>
      <footer className="flex items-center gap-2 border-t border-border px-6 py-4">
        <ShareButton address={position.address} text={shareText} variant="mulligan" size="sm" />
        <Button asChild variant="ghost" size="sm" className="ml-auto">
          <Link href={`/trade/${position.symbol}`}>Back to trading</Link>
        </Button>
      </footer>
    </article>
  );
}
