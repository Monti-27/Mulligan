"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { BorderBeam } from "@/components/magicui/border-beam";
import { cn } from "@/components/ui/cn";
import { Check, X } from "@/components/ui/icons";
import { Reveal } from "@/components/ui/reveal";
import { deployment } from "@/lib/data/paper/deployment";
import { CountUp, LiquidationUnits, LiveRate, PremiumCurve } from "./charts";
import { Cite } from "./section";

/**
 * Story blocks. Every number is either sourced (Cite), from the backtest, or read from the
 * deployment config. Grids sit flush to the page rails and are divided by the same hairlines.
 */

const markup = deployment.config.mulliganMarkupBps / 10_000;
const flush = "offscreen-skip grid gap-px border-t border-border bg-border";
const cell = "bg-bg p-7 md:p-10";

// ---------- the problem, pictured ----------

export function ProblemViz() {
  return (
    <div className={cn(flush, "md:grid-cols-[1.35fr_1fr]")}>
      <div className={cell}>
        <LiquidationUnits cite={<Cite id="oct10Decrypt" />} citeLongs={<Cite id="oct10Longs" />} />
      </div>
      <div className="grid gap-px bg-border">
        <div className={cn(cell, "flex flex-col justify-center gap-3")}>
          <span className="num text-[56px] leading-none font-medium tracking-[-0.045em]">
            <CountUp value={1_618_240} />
          </span>
          <span className="text-[14.5px] leading-snug text-[#b0b5b1]">
            traders liquidated in those 24 hours
            <Cite id="oct10Count" />
          </span>
        </div>
        <div className={cn(cell, "flex flex-col justify-center gap-3")}>
          <span className="num text-[56px] leading-none font-medium tracking-[-0.045em]">
            $7B+
          </span>
          <span className="text-[14.5px] leading-snug text-[#b0b5b1]">
            of it gone in under an hour. No time to rethink an entry
            <Cite id="oct10Count" />.
          </span>
        </div>
      </div>
    </div>
  );
}

export function Rules() {
  const rules: Array<[string, string]> = [
    ["What comes back", "The realized loss, capped at your collateral."],
    ["If you get liquidated", "Inside the window the trade is taken back for you."],
    ["When the clock starts", "At the fill, not when you send the request."],
    ["What it costs", "The price is paid up front and kept by the pool, used or not."],
  ];
  return (
    <dl className="grid gap-px border-t border-border bg-border md:grid-cols-2 xl:grid-cols-4">
      {rules.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-2 bg-bg px-6 py-6 md:px-8">
          <dt className="text-[13px] text-faint">{k}</dt>
          <dd className="text-[14.5px] leading-[1.5] text-text">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- pricing, pictured ----------

function Legend({ color, dashed, ring, children }: { color: string; dashed?: boolean; ring?: boolean; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[12.5px] text-muted">
      {ring ? (
        <span aria-hidden className="size-2.5 rounded-full border-2" style={{ borderColor: color }} />
      ) : (
        <span aria-hidden className="h-0.5 w-5" style={dashed ? { borderTop: `2px dashed ${color}` } : { background: color }} />
      )}
      {children}
    </span>
  );
}

export function PricingViz() {
  const factors: Array<[string, string]> = [
    ["0.3989", "at-the-money factor"],
    ["σ", "daily volatility"],
    ["√T", "window, in days"],
    ["size", "your position"],
    [`${markup.toFixed(1)}`, "pool markup"],
  ];
  return (
    <div className={cn(flush, "lg:grid-cols-[1.3fr_1fr]")}>
      <div className={cn(cell, "flex flex-col gap-7 lg:col-span-2")}>
        <h3 className="text-[15px] font-medium">The formula</h3>
          <div className="flex flex-wrap items-start gap-x-4 gap-y-6 md:gap-x-5">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[24px] md:text-[30px] leading-none text-text">price</span>
              <span className="text-[12px] leading-none text-faint">what you pay</span>
            </div>
            <span className="font-mono text-[24px] md:text-[30px] leading-none text-faint">=</span>
            {factors.map(([value, label], i) => (
              <div key={label} className="flex items-start gap-4 md:gap-5">
                {i > 0 ? <span className="font-mono text-[24px] md:text-[30px] leading-none text-faint">×</span> : null}
                <div className="flex flex-col gap-2">
                  <span className="border-b border-white/25 pb-3 font-mono text-[24px] md:text-[30px] leading-none text-text">{value}</span>
                  <span className="text-[12px] leading-none text-faint">{label}</span>
                </div>
              </div>
            ))}
          </div>
      </div>
      <div className={cn(cell, "flex flex-col gap-6")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-medium">Mulligan price by window length, % of position size</h3>
          <span className="text-[12px] text-faint">Backtest: Binance SOLUSDT, 129,600 one-minute candles, Sep 1 to Nov 30, 2026</span>
        </div>
        <PremiumCurve markup={markup} />
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Legend color="#f3f4f6">What Mulligan charges</Legend>
          <Legend color="#9aa39c" dashed>
            Fair value
          </Legend>
          <Legend color="#f2a65a" ring>
            Refund with perfect hindsight
          </Legend>
          <Legend color="#c9cdc9" ring>
            Average refund, hold to end
          </Legend>
        </div>
      </div>
      <div className={cn(cell, "flex flex-col gap-6")}>
        <p className="text-[14.5px] leading-relaxed text-[#b0b5b1]">
          A mulligan is an at-the-money option on your own entry. The pool charges {markup.toFixed(1)}× its fair value, which sits above what even perfect
          hindsight took out in the backtest. Volatility is floored on chain at{" "}
          {(Math.min(...deployment.markets.map((m) => m.sigmaFloorBps)) / 100).toFixed(2)}% a day, so a quiet hour never makes it cheap.
        </p>
        <LiveRate />
        <div className="mt-auto flex items-start gap-3 text-[13px] leading-relaxed text-muted">
          <X aria-hidden className="mt-0.5 size-4 shrink-0 text-down" />
          <p>
            <span className="text-text">Long and short, mulligan the loser?</span> Two mulligan prices and two sets of fees to keep one move. With a markup above
            1, that loses on average.
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------- compared, as payoff shapes ----------

const ALTERNATIVES = [
  {
    name: "Mulligan",
    shape: "M6,42 H60 L114,8",
    extra: null,
    featured: true,
    rows: [
      ["Worst case, first hour", "Mulligan price + fees", true],
      ["A wick through your level", "Nothing locked in", true],
      ["Setup", "One tap on the ticket", true],
    ],
  },
  {
    name: "Plain perp",
    shape: "M22,64 L114,8",
    extra: "liq",
    featured: false,
    rows: [
      ["Worst case, first hour", "All of your collateral", false],
      ["A wick through your level", "Liquidated", false],
      ["Setup", "One ticket", true],
    ],
  },
  {
    name: "Stop-loss",
    shape: "M6,54 H36 L114,8",
    extra: "slip",
    featured: false,
    rows: [
      ["Worst case, first hour", "Stop distance + slippage", false],
      ["A wick through your level", "Sold at the bottom", false],
      ["Setup", "One extra order", true],
    ],
  },
  {
    name: "Buying a put",
    shape: "M6,50 H60 L114,16",
    extra: null,
    featured: false,
    rows: [
      ["Worst case, first hour", "Option premium", true],
      ["A wick through your level", "Protected", true],
      ["Setup", "Second venue, second trade", false],
    ],
  },
] as const;

export function PayoffCompare() {
  return (
    <div className={cn(flush, "sm:grid-cols-2 lg:grid-cols-4")}>
      {ALTERNATIVES.map((a) => (
        <div key={a.name} className={cn("relative flex flex-col gap-6 p-7 md:p-8", a.featured ? "bg-[#0b0c0f]" : "bg-bg")}>
          {a.featured ? <BorderBeam size={110} duration={9} colorFrom="#e9ebe9" colorTo="#6b7069" /> : null}
          <div className="flex items-center justify-between">
            <h3 className={cn("text-[18px] font-medium tracking-[-0.02em]", a.featured && "text-accent")}>{a.name}</h3>
            <span className="text-[11px] text-faint">P&L vs price</span>
          </div>
          <svg viewBox="0 0 120 72" className="h-auto w-full" aria-hidden>
            <line x1="0" x2="120" y1="36" y2="36" stroke="rgb(255 255 255 / 0.12)" />
            <line x1="60" x2="60" y1="2" y2="70" stroke="rgb(255 255 255 / 0.08)" strokeDasharray="2 3" />
            <path d={a.shape} fill="none" stroke={a.featured ? "#e9ebe9" : "#c9cdc9"} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {a.extra === "liq" ? <circle cx="22" cy="64" r="3.5" fill="#f2545b" /> : null}
            {a.extra === "slip" ? <path d="M28,54 L32,66 L36,54" fill="none" stroke="#f2545b" strokeWidth="1.5" strokeDasharray="2 2" /> : null}
          </svg>
          <dl className="flex flex-col divide-y divide-border border-t border-border">
            {a.rows.map(([k, v, good]) => (
              <div key={k} className="flex flex-col gap-1 py-3">
                <dt className="text-[11.5px] text-faint">{k}</dt>
                <dd className="flex items-center gap-2 text-[14px] text-text">
                  {good ? <Check aria-hidden className="size-3.5 shrink-0 text-accent" /> : <X aria-hidden className="size-3.5 shrink-0 text-down" />}
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

// ---------- prior art, as a timeline ----------

export function Timeline() {
  const steps: Array<{ year: string; tag: string; title: string; body: ReactNode; now?: boolean }> = [
    {
      year: "2016",
      tag: "First shipped",
      title: "A forex broker ships it",
      body: (
        <>
          easyMarkets launches dealCancellation: pay a small fee at open, cancel a losing deal within 60 minutes, get the loss back
          <Cite id="dealCancellationLaunch" />.
        </>
      ),
    },
    {
      year: "2020",
      tag: "Extended",
      title: "Longer windows, 30,000+ trades",
      body: (
        <>
          They extend it to 1, 3 and 6 hours, price it from market volatility and report more than 30,000 covered trades
          <Cite id="dealCancellationHours" />.
        </>
      ),
    },
    {
      year: "2026",
      tag: "On chain",
      title: "Mulligan puts it on chain",
      body: "Same idea, open rules: a Solana program anyone can read, a pool anyone can fund, and an oracle price instead of a broker's quote.",
      now: true,
    },
  ];
  return (
    <div className={cn(flush, "md:grid-cols-3")}>
      {steps.map((s, i) => (
        <div key={s.year} className={cn(cell, "flex")}>
          <Reveal delay={i * 140} className="flex flex-col">
            <span className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.08em] text-faint uppercase">
              <span aria-hidden className={cn("size-[7px]", s.now ? "bg-text" : "border border-white/45")} />
              {s.tag}
            </span>
            <span className="num mt-8 text-[56px] leading-none font-medium tracking-[-0.045em] text-text">{s.year}</span>
            <h3 className="mt-6 text-[18px] font-medium tracking-[-0.02em]">{s.title}</h3>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#b0b5b1]">{s.body}</p>
          </Reveal>
        </div>
      ))}
    </div>
  );
}

// ---------- limits ----------

const LIMITS = [
  ["unlimited", "Capped at collateral", "The refund covers the loss up to the collateral on the trade. Leverage changes your size, not the cap."],
  ["forever", "10 minutes or 1 hour", "The window runs from the fill. After it closes, the position is a normal perp."],
  ["free", "Paid up front", "The mulligan price is charged at open and kept by the pool whether or not you use it."],
  ["a profit button", "Only when you are down", "Mulligan pays when the trade is losing. Up on the trade, you close as usual and keep the gain."],
  ["mainnet", "Devnet and paper", "The program targets Solana devnet. Paper mode runs the same rules on live Coinbase prices with test USDC."],
  ["a stop-loss", "You decide", "Nothing sells for you. You choose inside the window, and a liquidation in that window is taken back for you."],
] as const;

export function Limits() {
  return (
    <div className={cn(flush, "md:grid-cols-2 lg:grid-cols-3")}>
      {LIMITS.map(([not, is, body]) => (
        <div key={not} className={cn(cell, "flex flex-col gap-3")}>
          <span className="text-[13px] text-faint">
            Not <span className="text-[#8d928e] line-through decoration-down/70 decoration-2">{not}</span>
          </span>
          <h3 className="text-[22px] font-medium tracking-[-0.025em]">{is}</h3>
          <p className="text-[14.5px] leading-relaxed text-[#b0b5b1]">{body}</p>
        </div>
      ))}
    </div>
  );
}

// ---------- FAQ ----------

const FAQ: Array<[string, string]> = [
  [
    "Who pays the refund?",
    "The LP pool. It is the counterparty to every trade and the seller of every mulligan. It collects the mulligan price on each trade that buys one and pays refunds out of the same pot.",
  ],
  [
    "How does the pool come out ahead?",
    `The mulligan is priced at ${markup.toFixed(1)}× its fair value. Across many trades the premiums are expected to exceed the refunds, the same way an options desk earns its spread. Trading fees go to the pool too, minus the protocol share.`,
  ],
  [
    "What stops someone from timing it perfectly?",
    "Fills use the first oracle price after the request, so you cannot take a mulligan against a price you already saw. And the markup is set above the payout a trader with perfect hindsight would have taken in the backtest.",
  ],
  [
    "What if the oracle is slow or wide?",
    "The program rejects stale prices and prices with a confidence band wider than the configured limit. A request that cannot fill can be cancelled and its escrow comes back.",
  ],
  [
    "What happens if I get liquidated inside the window?",
    "The liquidation settles as a mulligan: the loss is refunded up to your collateral, minus the close fee.",
  ],
  [
    "Where do paper-mode prices come from?",
    "Coinbase's public SOL-USD feed, live in your browser. Fees, leverage, windows and pool limits are read from the devnet deployment config, and fills, mulligans and liquidations run the program's own math.",
  ],
];

/** Plus that folds into a minus: the upright bar lies down when the row opens. */
function Toggle({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-300",
        open ? "border-text bg-text text-bg" : "border-border-strong text-muted group-hover:border-white/40 group-hover:text-text",
      )}
    >
      <span className="absolute h-[1.5px] w-3 bg-current" />
      <span className={cn("absolute h-3 w-[1.5px] bg-current transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", open && "rotate-90")} />
    </span>
  );
}

/** One question open at a time. The answer grows open, un-blurs and rises a few pixels. */
export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="flex h-full flex-col divide-y divide-border">
      {FAQ.map(([q, a], i) => {
        const on = open === i;
        return (
          <div key={q} className={cn("relative transition-colors duration-500", on && "bg-white/[0.022]")}>
            <span aria-hidden className={cn("absolute inset-y-0 left-0 w-px origin-top bg-text transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", on ? "scale-y-100" : "scale-y-0")} />
            <button
              type="button"
              aria-expanded={on}
              aria-controls={`faq-${i}`}
              onClick={() => setOpen(on ? null : i)}
              className="group flex w-full cursor-pointer items-center gap-5 px-6 py-6 text-left md:px-10"
            >
              <span className={cn("num font-mono text-[11.5px] transition-colors duration-300", on ? "text-text" : "text-faint")}>0{i + 1}</span>
              <span className={cn("flex-1 text-[17px] tracking-[-0.01em] transition-colors duration-300", on ? "text-text" : "text-[#c9cdc9] group-hover:text-text")}>{q}</span>
              <Toggle open={on} />
            </button>
            <AnimatePresence initial={false}>
              {on ? (
                <motion.div
                  id={`faq-${i}`}
                  key="a"
                  initial={{ height: 0 }}
                  animate={{ height: "auto" }}
                  exit={{ height: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <motion.p
                    initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: 4, filter: "blur(4px)" }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.06 }}
                    className="max-w-2xl pr-6 pb-8 pl-[66px] text-[15px] leading-relaxed text-[#b0b5b1] md:pl-[82px]"
                  >
                    {a}
                  </motion.p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
