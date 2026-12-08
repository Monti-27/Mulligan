"use client";

import type { QuoteResponse } from "@mulligan/schemas";
import { AnimatedUsd, PriceFlow, UsdFlow } from "@/components/ui/animated-number";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBps, usdFromBase } from "@/lib/format";
import { SlippageSetting } from "./slippage-setting";

export function TicketSummary({ quote, loading = false }: { quote: QuoteResponse | undefined; loading?: boolean }) {
  const empty = loading ? <Skeleton className="inline-block h-2 w-10" /> : "—";
  return (
    <section className="ticket-estimate" aria-label="Order estimate" aria-busy={loading}>
      <div className="ticket-label"><h2>Order estimate</h2><span className="order-method">Market</span></div>
      <dl className="estimate-prices">
        <div><dt>Est. entry price</dt><dd>{quote ? <PriceFlow e8={quote.entryPriceEstimateE8} prefix="$" /> : empty}</dd></div>
        <div><dt>Liq. price</dt><dd>{quote ? <PriceFlow e8={quote.liquidationPriceE8} prefix="$" /> : empty}</dd></div>
      </dl>
      <dl className="estimate-costs">
        <div><dt>Position size</dt><dd>{quote ? <UsdFlow units={quote.sizeUsd} /> : empty}</dd></div>
        <div><dt>Open fee</dt><dd>{quote ? <UsdFlow units={quote.openFee} /> : empty}</dd></div>
        <div><dt>Protection premium</dt><dd>{quote ? (quote.mulliganWindowSeconds === null ? "Off" : <UsdFlow units={quote.mulliganPremium} />) : empty}</dd></div>
      </dl>
    </section>
  );
}

export function TicketTotal({ quote, loading }: { quote?: QuoteResponse; loading: boolean }) {
  return (
    <div className="estimate-total">
      <span>You pay</span>
      {loading ? <Skeleton className="h-4 w-14" /> : <AnimatedUsd value={quote ? usdFromBase(quote.totalCost) : 0} className="num" />}
    </div>
  );
}

export function TicketFootnote({ slippageBps, onSlippageChange }: { slippageBps: number; onSlippageChange: (bps: number) => void }) {
  return (
    <div className="ticket-footnote">
      <span>Fills at the next price</span>
      <span>Max slippage <SlippageSetting value={slippageBps} onChange={onSlippageChange} label={formatBps(slippageBps)} /></span>
    </div>
  );
}
