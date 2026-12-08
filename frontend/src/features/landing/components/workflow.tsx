"use client";

import { useInView } from "motion/react";
import { useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Reveal } from "@/components/ui/reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useLiveQuote } from "@/features/trade/hooks/use-live-quote";
import { usdFromBase } from "@/lib/format";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { useWorstWindow } from "./hero";

const COLLATERAL = 200;
const LEVERAGE_X10 = 50;
const usd = (n: number) => `$${n.toFixed(2)}`;

type Tone = "plain" | "down" | "back";
type Line = [label: string, value: string | null, tone?: Tone];

const TONE: Record<Tone, string> = { plain: "text-text", down: "text-down", back: "text-up" };

/** Key and value rows; the last row is the step's bottom line and sits above a rule. */
function Ledger({ lines }: { lines: Line[] }) {
  return (
    <dl className="flex flex-col">
      {lines.map(([label, value, tone = "plain"], i) => {
        const last = i === lines.length - 1;
        return (
          <div key={label} className={cn("flex items-center justify-between gap-4", last ? "mt-2 h-11 border-t border-border" : "h-8")}>
            <dt className={cn("text-[13px]", last ? "text-text" : "text-muted")}>{label}</dt>
            <dd className={cn("num", last ? "text-[15px] font-medium" : "text-[13px]", TONE[tone])}>{value ?? <Skeleton className="h-3 w-14" />}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function Step({ n, title, children, lines, delay, extra }: { n: number; title: string; children: ReactNode; lines: Line[]; delay: number; extra?: ReactNode }) {
  return (
    <li className="flex bg-bg">
      <Reveal delay={delay} className="flex flex-1 flex-col px-6 pt-8 pb-7 md:px-8">
        <span className="num text-[13px] text-faint">0{n}</span>
        <h3 className="mt-5 text-[24px] leading-[1.1] font-medium tracking-[-0.03em] text-text">{title}</h3>
        <p className="mt-3 min-h-[66px] text-[14.5px] leading-[1.5] text-muted">{children}</p>
        <div className="mt-auto pt-8">
          {extra}
          <Ledger lines={lines} />
        </div>
      </Reveal>
    </li>
  );
}

/** The ten minutes as a bar that empties once, when the row scrolls into view. */
function WindowBar() {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useInView(ref, { once: true, amount: 1 });
  return (
    <div ref={ref} className="mb-3 flex flex-col gap-2">
      <div className="h-[3px] overflow-hidden bg-white/[0.08]">
        <div className="h-full origin-left bg-text transition-transform duration-[4000ms] ease-linear" style={{ transform: `scaleX(${shown ? 0 : 1})` }} />
      </div>
      <div className="num flex justify-between text-[11px] text-faint">
        <span>10:00</span>
        <span>0:00</span>
      </div>
    </div>
  );
}

/**
 * How it works as one trade read left to right: the $200 long from the chart at the top of the
 * page, priced, opened, carried through the day's worst ten minutes and taken back. Every figure
 * is live or measured.
 */
export function Workflow() {
  const { window: w, loading } = useWorstWindow();
  const { data } = useMarket(DEFAULT_MARKET);
  const ten = useLiveQuote({ collateralUsd: COLLATERAL, leverageX10: LEVERAGE_X10, windowIndex: 0 });
  const hour = useLiveQuote({ collateralUsd: COLLATERAL, leverageX10: LEVERAGE_X10, windowIndex: 1 });
  const size = (COLLATERAL * LEVERAGE_X10) / 10;
  const p10 = ten ? usdFromBase(ten.mulliganPremium) : null;
  const p60 = hour ? usdFromBase(hour.mulliganPremium) : null;
  const openFee = ten ? usdFromBase(ten.openFee) : null;
  const fees = ten ? usdFromBase(BigInt(ten.openFee) + BigInt(ten.closeFeeEstimate)) : null;
  const loss = w ? Math.min(COLLATERAL, size * w.drop) : null;
  const sigma = data?.market ? `${(data.market.sigmaDailyBps / 100).toFixed(2)}%` : null;
  return (
    <div id="how-stage" className="border-t border-border">
      <ol className="grid gap-px bg-border md:grid-cols-2 xl:grid-cols-4">
        <Step
          n={1}
          title="See the price"
          delay={0}
          lines={[
            ["SOL volatility, 1 day", sigma],
            ["10 minute mulligan", p10 !== null ? usd(p10) : null],
            ["1 hour mulligan", p60 !== null ? usd(p60) : null],
            ["Position", `$${size.toLocaleString("en-US")}`],
          ]}
        >
          Before you connect anything, the ticket quotes the mulligan for your size from live volatility.
        </Step>
        <Step
          n={2}
          title="Open the trade"
          delay={120}
          lines={[
            ["Collateral", usd(COLLATERAL)],
            ["Open fee", openFee !== null ? usd(openFee) : null],
            ["Mulligan, 10 minutes", p10 !== null ? usd(p10) : null],
            ["You pay", p10 !== null && openFee !== null ? usd(COLLATERAL + openFee + p10) : null],
          ]}
        >
          Long or short, collateral, leverage, and a window if you want one. One signature, filled at the next price.
        </Step>
        <Step
          n={3}
          title="The window runs"
          delay={240}
          extra={<WindowBar />}
          lines={[
            ["Entry", w ? usd(w.entry) : loading ? null : "Unavailable"],
            ["Low inside the window", w ? usd(w.low) : loading ? null : "Unavailable"],
            ["Position", loss !== null ? `−${usd(loss)}` : loading ? null : "Unavailable", "down"],
          ]}
        >
          The clock starts at the fill. Close whenever you like, or keep the trade if it is winning.
        </Step>
        <Step
          n={4}
          title="Take it back"
          delay={360}
          lines={[
            ["Loss refunded by the pool", loss !== null ? `+${usd(loss)}` : loading ? null : "Unavailable", "back"],
            ["Mulligan, paid at open", p10 !== null ? `−${usd(p10)}` : null],
            ["Trading fees", fees !== null ? `−${usd(fees)}` : null],
            ["You end at", p10 !== null && fees !== null ? `−${usd(p10 + fees)}` : null],
          ]}
        >
          Down inside the window? One tap settles the position and the loss comes back, up to your collateral.
        </Step>
      </ol>
      <p className="border-t border-border px-6 py-4 text-[12.5px] leading-relaxed text-faint md:px-8">
        The example is the trade from the chart at the top: ${COLLATERAL} at {LEVERAGE_X10 / 10}x, long SOL through the worst 10 minutes of the last day. Prices are today&apos;s.
      </p>
    </div>
  );
}
