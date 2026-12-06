"use client";

import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { MulliganIcon } from "@/components/ui/icons";
import { useNow } from "@/components/ui/use-now";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { usePool } from "@/features/pool/hooks/use-pool";
import { useLiveQuote, useMulliganPct } from "@/features/trade/hooks/use-live-quote";
import { formatBps, formatCountdown, formatUsd } from "@/lib/format";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { PayoffChart, PoolEdge } from "./charts";

/** A cell of the feature grid: the illustration sits flush on top, a hairline, then title and one paragraph. */
function Cell({ title, body, children, className, wide = false }: { title: string; body: string; children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={cn("flex bg-bg", wide ? "flex-col md:flex-row" : "flex-col", className)}>
      <div className={cn("relative overflow-hidden border-border", wide ? "border-b md:order-2 md:flex-1 md:border-b-0 md:border-l" : "h-[232px] border-b")}>{children}</div>
      <div className={cn("p-7 md:p-8", wide && "flex flex-col justify-center md:w-[36%]")}>
        <h3 className="text-[19px] font-medium tracking-[-0.02em]">{title}</h3>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#b0b5b1]">{body}</p>
      </div>
    </div>
  );
}

// ---------- illustrations ----------

/** A 10-minute window drawn as 60 ticks of ten seconds each, draining in real time. */
function WindowArt() {
  const now = useNow();
  const total = 600;
  const left = now > 0 ? total - (now % total) : total;
  const ticks = 60;
  const gone = Math.floor(((total - left) / total) * ticks);
  return (
    <div className="flex h-full flex-col justify-center gap-6 px-7 md:px-8">
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-end gap-3">
          <span className="num text-[52px] leading-[0.9] font-medium tracking-[-0.05em]">{formatCountdown(left)}</span>
          <span className="pb-1 text-[12.5px] leading-tight text-faint">
            left on the mulligan
            <br />
            10 minute window
          </span>
        </div>
        <span className="inline-flex h-9 shrink-0 items-center gap-2 rounded-control bg-text px-3.5 text-[13px] font-medium text-bg">
          <MulliganIcon className="size-4" /> Take a mulligan
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex h-11 items-end gap-[3px]" aria-hidden>
          {Array.from({ length: ticks }, (_, i) => {
            const spent = i < gone;
            const head = i === gone;
            return (
              <span
                key={i}
                className={cn(
                  "flex-1 rounded-[1px] transition-[height,background-color] duration-500",
                  spent ? "h-5 bg-white/[0.09]" : head ? "h-11 bg-white shadow-[0_0_14px_2px_rgb(94_243_161/0.9)]" : "h-8 bg-accent",
                )}
                style={!spent && !head ? { opacity: 0.45 + 0.55 * ((i - gone) / (ticks - gone)) } : undefined}
              />
            );
          })}
        </div>
        <div className="flex justify-between font-mono text-[10.5px] text-faint">
          <span>Filled 0:00</span>
          <span>each tick is 10 seconds</span>
          <span>Closes 10:00</span>
        </div>
      </div>
    </div>
  );
}

/** The mulligan choice as it sits on the ticket, priced live for a $1,000 position. */
function PriceArt() {
  const ten = useLiveQuote({ collateralUsd: 200, leverageX10: 50, windowIndex: 0 });
  const hour = useLiveQuote({ collateralUsd: 200, leverageX10: 50, windowIndex: 1 });
  const tenPct = useMulliganPct(0);
  const hourPct = useMulliganPct(1);
  const rows: Array<[string, string, string, boolean]> = [
    ["No mulligan", "$0.00", "", false],
    ["10 minutes", ten ? formatUsd(ten.mulliganPremium) : "…", tenPct === null ? "" : `${tenPct.toFixed(2)}%`, true],
    ["1 hour", hour ? formatUsd(hour.mulliganPremium) : "…", hourPct === null ? "" : `${hourPct.toFixed(2)}%`, false],
  ];
  return (
    <div className="flex h-full flex-col">
      {rows.map(([label, price, pct, on]) => (
        <div key={label} className={cn("flex flex-1 items-center gap-3 border-b border-border px-7 md:px-8", on && "bg-white/[0.035]")}>
          <span className={cn("grid size-4 place-items-center rounded-full border", on ? "border-text" : "border-white/25")}>{on ? <span className="size-2 rounded-full bg-text" /> : null}</span>
          <span className={cn("flex-1 text-[14px]", on ? "text-text" : "text-muted")}>{label}</span>
          <span className="num text-[12px] text-faint">{pct}</span>
          <span className="num w-16 text-right text-[15px] text-text">{price}</span>
        </div>
      ))}
      <span className="flex h-10 shrink-0 items-center px-7 text-[11.5px] text-faint md:px-8">Live, for a $1,000 position at 5x</span>
    </div>
  );
}

/** Price falls through the liquidation line; the position snaps back to entry. */
function LiquidationArt() {
  return (
    <svg viewBox="0 0 300 176" className="size-full" role="img" aria-label="A liquidation inside the window is taken back">
      <line x1="16" x2="284" y1="52" y2="52" stroke="rgb(255 255 255 / 0.25)" strokeDasharray="4 5" />
      <text x="18" y="44" fill="#9aa39c" fontSize="10">Entry</text>
      <line x1="16" x2="284" y1="132" y2="132" stroke="var(--color-down)" strokeOpacity="0.7" strokeDasharray="4 5" />
      <text x="18" y="148" fill="var(--color-down)" fontSize="10">Liquidation</text>
      <path d="M16,52 C60,50 70,70 100,78 S150,96 176,132" fill="none" stroke="var(--color-down)" strokeWidth="2" />
      <circle cx="176" cy="132" r="4.5" fill="var(--color-down)" />
      <path d="M182,126 C214,112 226,84 228,60" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M222,66 228,56 235,65" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="228" cy="52" r="5" fill="#07080a" stroke="var(--color-accent)" strokeWidth="2" />
      <text x="240" y="56" fill="var(--color-accent)" fontSize="10">Taken back</text>
    </svg>
  );
}

function FillArt() {
  const steps = [
    ["You sign", "t"],
    ["Next price", "t + 1"],
    ["Filled", "t + 1"],
  ] as const;
  return (
    <div className="flex h-full flex-col justify-center px-7">
      <div className="relative flex items-center justify-between">
        <span aria-hidden className="absolute inset-x-2 top-[7px] h-px bg-gradient-to-r from-white/20 via-accent/70 to-accent" />
        {steps.map(([label, t], i) => (
          <div key={label} className="relative flex flex-col items-center gap-2.5">
            <span className={cn("size-[15px] rounded-full border-2 bg-bg", i === 0 ? "border-white/40" : "border-accent", i === 2 && "bg-accent")} />
            <span className="text-[12.5px] font-medium">{label}</span>
            <span className="font-mono text-[10.5px] text-faint">{t}</span>
          </div>
        ))}
      </div>
      <p className="mt-5 text-center text-[11.5px] text-faint">Never the price you were looking at.</p>
    </div>
  );
}

/** Worked example with a $100 collateral: the refund covers the loss up to the cap. */
function CapArt() {
  const rows = [
    { label: "Loss of $60", loss: 60, refund: 60 },
    { label: "Loss of $140", loss: 140, refund: 100 },
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-4 px-7 md:px-8">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-muted">{r.label}</span>
            <span className="num text-text">${r.refund} back</span>
          </div>
          <div className="relative h-2 overflow-hidden bg-white/[0.05]">
            <span className="absolute inset-y-0 left-0 bg-down/60" style={{ width: `${(r.loss / 160) * 100}%` }} />
            <span className="absolute inset-y-0 left-0 bg-text" style={{ width: `${(r.refund / 160) * 100}%` }} />
          </div>
        </div>
      ))}
      <div className="relative h-4">
        <span className="absolute -top-[74px] bottom-4 w-px bg-white/30" style={{ left: `${(100 / 160) * 100}%` }} />
        <span className="absolute bottom-0 -translate-x-1/2 font-mono text-[10px] text-faint" style={{ left: `${(100 / 160) * 100}%` }}>
          cap = $100 collateral
        </span>
      </div>
    </div>
  );
}

/** Money in and out of the pool: three lanes between two parties, dashes moving the way the money does. */
function PoolArt() {
  const pool = usePool();
  const { data } = useMarket(DEFAULT_MARKET);
  const cfg = data?.config;
  const lanes: Array<{ label: string; detail: string; back?: boolean }> = [
    { label: "Mulligan price", detail: cfg ? `${(cfg.mulliganMarkupBps / 10_000).toFixed(1)}x fair value` : "" },
    { label: "Trading fees", detail: cfg ? `${cfg.openFeeBps} + ${cfg.closeFeeBps} bps` : "" },
    { label: "Refunds", detail: "up to your collateral", back: true },
  ];
  return (
    <div className="flex h-full flex-col">
      <div className="grid flex-1 grid-cols-[minmax(0,0.7fr)_minmax(0,2fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col justify-center gap-1 border-r border-border px-6 md:px-8">
          <span className="text-[15px] font-medium">Traders</span>
          <span className="text-[12.5px] text-faint">buy the mulligan</span>
        </div>
        <div className="flex flex-col">
          {lanes.map((l) => (
            <div key={l.label} className="flex flex-1 items-center gap-4 border-b border-border px-5 last:border-b-0 md:px-6">
              <span className="w-[104px] shrink-0 text-[13.5px] text-text">{l.label}</span>
              <span aria-hidden className="flex min-w-6 flex-1 items-center gap-1.5 text-muted">
                {l.back ? <span className="text-[13px] leading-none">←</span> : null}
                <span className={cn("h-px flex-1 flow-dash", l.back && "flow-dash-back")} />
                {l.back ? null : <span className="text-[13px] leading-none">→</span>}
              </span>
              <span className="num shrink-0 text-right text-[12px] text-faint max-sm:hidden">{l.detail}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col justify-center gap-1.5 border-l border-border px-6 md:px-8">
          <span className="text-[15px] font-medium">LP pool</span>
          <span className="num text-[26px] leading-none font-medium tracking-[-0.03em]">{pool.data ? formatUsd(pool.data.totalAssets, { compact: true }) : "…"}</span>
          <span className="num mt-1 text-[11.5px] text-faint">{pool.data ? `${formatBps(pool.data.maxUtilizationBps)} utilization cap` : ""}</span>
        </div>
      </div>
      <p className="flex h-11 shrink-0 items-center border-t border-border px-6 text-[12px] text-faint md:px-8">
        {cfg ? `${formatBps(cfg.protocolShareBps)} of trading fees go to the protocol, the rest stays in the pool.` : ""}
      </p>
    </div>
  );
}

/** Feature grid, flush to the rails: cells divided by the same hairlines as the page frame. */
export function Bento() {
  return (
    <div className="offscreen-skip grid gap-px border-t border-border bg-border md:grid-cols-6">
      <Cell className="md:col-span-4" title="A window, not a promise" body="Every trade can carry a 10-minute or 1-hour mulligan. While the window is open, one tap settles the position and sends the loss back to you.">
        <WindowArt />
      </Cell>
      <Cell className="md:col-span-2" title="Priced before you sign" body="The mulligan price comes from live SOL volatility and the window length. You see it on the ticket, to the cent, before anything is signed.">
        <PriceArt />
      </Cell>
      <Cell className="md:col-span-2" title="Liquidated? Still a mulligan." body="If the market liquidates you inside the window, the program settles it as a mulligan on its own. You do not have to be watching.">
        <LiquidationArt />
      </Cell>
      <Cell className="md:col-span-2" title="No stale fills" body="Orders and mulligans fill at the first oracle price published after your request, so nobody can take a mulligan against a price they already saw.">
        <FillArt />
      </Cell>
      <Cell className="md:col-span-2" title="Capped at your collateral" body="The refund covers the realized loss up to the collateral on the trade. Leverage changes your size, not the cap.">
        <CapArt />
      </Cell>
      <Cell wide className="md:col-span-6" title="A pool on the other side" body="Liquidity providers are the counterparty to every trade and the seller of every mulligan. Premiums and fees flow in, refunds flow out, and the markup is the pool's edge.">
        <PoolArt />
      </Cell>
    </div>
  );
}

/** Three plain definitions, one per cell. */
export function Primer() {
  const items = [
    ["01", "A perp", "A perpetual lets you go long or short SOL with leverage, without owning it and without an expiry. Small moves become big gains, and big losses."],
    ["02", "A mulligan", "An optional add-on you buy when you open. For a short window after the fill, you can cancel the trade's loss. If the trade is winning, you just keep it."],
    ["03", "A price", "The mulligan is an option on your own entry. It is priced like one, from volatility and time, and paid up front. No hidden conditions afterwards."],
  ] as const;
  return (
    <div className="offscreen-skip grid gap-px border-t border-border bg-border md:grid-cols-3">
      {items.map(([n, title, body]) => (
        <div key={n} className="flex flex-col gap-4 bg-bg p-7 md:p-9">
          <span className="font-mono text-[11.5px] text-accent">{n}</span>
          <h3 className="text-[24px] font-medium tracking-[-0.03em]">{title}</h3>
          <p className="text-[15px] leading-relaxed text-[#b0b5b1]">{body}</p>
        </div>
      ))}
    </div>
  );
}

/** The same product from both seats, each with its own picture. */
export function TwoSides() {
  const { data } = useMarket(DEFAULT_MARKET);
  const pool = usePool();
  const markup = data ? data.config.mulliganMarkupBps / 10_000 : null;
  const sides = [
    {
      tag: "If you trade",
      title: "Your downside becomes a flat line.",
      caption: "$1,000 of SOL at 5x. Dashed: a plain perp. Green: the same trade with a 1-hour mulligan, at the live price.",
      art: <PayoffChart />,
      points: [
        "Know the worst case inside the window before you open.",
        "Trade news and volatile opens without a stop a wick can trigger.",
        "Keep all of the upside. Mulligan only matters when you are down.",
      ],
      href: `/trade/${DEFAULT_MARKET}`,
      cta: "Open the trade screen",
    },
    {
      tag: "If you provide liquidity",
      title: "You sell the mulligan, at a markup.",
      caption: null,
      art: markup ? <PoolEdge markup={markup} /> : null,
      points: [
        `Every mulligan is sold at ${markup ? `${markup.toFixed(1)}x` : "a markup over"} its fair value. That spread is the pool's edge.`,
        `Trading fees go to the pool too, minus a ${data ? formatBps(data.config.protocolShareBps) : "protocol"} protocol share.`,
        `Reserved payouts are capped at ${pool.data ? formatBps(pool.data.maxUtilizationBps) : "a set"} utilization, so withdrawals stay orderly.`,
      ],
      href: "/pool",
      cta: "See the pool",
    },
  ];
  return (
    <div className="offscreen-skip grid gap-px border-t border-border bg-border md:grid-cols-2">
      {sides.map((s) => (
        <div key={s.tag} className="flex flex-col gap-6 bg-bg p-7 md:p-10">
          <div className="flex flex-col gap-3">
            <span className="font-mono text-[11.5px] tracking-[0.04em] text-accent uppercase">{s.tag}</span>
            <h3 className="max-w-sm text-[28px] leading-[1.12] font-medium tracking-[-0.03em]">{s.title}</h3>
          </div>
          <div className="rounded-card border border-white/[0.07] bg-white/[0.02] p-5">
            {s.art}
            {s.caption ? <p className="mt-3 text-[12px] leading-relaxed text-faint">{s.caption}</p> : null}
          </div>
          <ul className="flex flex-col gap-3">
            {s.points.map((p) => (
              <li key={p} className="flex gap-3 text-[14.5px] leading-relaxed text-[#b0b5b1]">
                <span aria-hidden className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" />
                {p}
              </li>
            ))}
          </ul>
          <a href={s.href} className="mt-auto inline-flex w-fit items-center gap-2 text-[14px] text-accent hover:underline">
            {s.cta} →
          </a>
        </div>
      ))}
    </div>
  );
}
