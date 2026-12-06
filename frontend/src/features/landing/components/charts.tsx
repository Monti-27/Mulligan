"use client";

import { useInView } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useLiveQuote, useMulliganPct } from "@/features/trade/hooks/use-live-quote";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { BACKTEST, fairMulliganPct } from "../content/backtest";

/** Mulligan price against window length: fair value, what the pool charges, and what the backtest paid out. */
export function PremiumCurve({ markup }: { markup: number }) {
  const W = 680;
  const H = 400;
  const pad = { l: 46, r: 20, t: 18, b: 36 };
  const maxT = 64;
  const maxP = 0.56;
  const x = (t: number) => pad.l + (t / maxT) * (W - pad.l - pad.r);
  const y = (p: number) => H - pad.b - (p / maxP) * (H - pad.t - pad.b);
  const fair = (t: number) => fairMulliganPct(BACKTEST.measuredSigmaDaily, t * 60);
  const path = (f: (t: number) => number) =>
    Array.from({ length: 61 }, (_, t) => `${t === 0 ? "M" : "L"}${x(t).toFixed(1)},${y(f(t)).toFixed(1)}`).join(" ");
  const charged = (t: number) => fair(t) * markup;
  const area = `${path(charged)} L${x(60)},${y(0)} L${x(0)},${y(0)} Z`;
  const dots = BACKTEST.windows.map((w) => ({
    t: w.seconds / 60,
    hold: Math.max(w.holdToEnd.long, w.holdToEnd.short),
    hind: Math.max(w.perfectTiming.long, w.perfectTiming.short),
  }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Mulligan price by window length, against backtest payouts">
      <defs>
        <linearGradient id="pc-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9ebe9" stopOpacity="0.22" />
          <stop offset="1" stopColor="#e9ebe9" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.1, 0.2, 0.3, 0.4, 0.5].map((p) => (
        <g key={p}>
          <line x1={pad.l} x2={W - pad.r} y1={y(p)} y2={y(p)} stroke="rgb(255 255 255 / 0.06)" strokeDasharray="2 5" />
          <text x={pad.l - 8} y={y(p) + 4} textAnchor="end" fontSize="11" fill="#6b7069">
            {p.toFixed(1)}%
          </text>
        </g>
      ))}
      {[10, 20, 30, 40, 50, 60].map((t) => (
        <text key={t} x={x(t)} y={H - 12} textAnchor="middle" fontSize="11" fill="#6b7069">
          {t === 60 ? "1 h" : `${t} min`}
        </text>
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.12)" />
      <path d={area} fill="url(#pc-fill)" />
      <path d={path(fair)} fill="none" stroke="#9aa39c" strokeWidth="1.5" strokeDasharray="5 5" />
      <path d={path(charged)} fill="none" stroke="#e9ebe9" strokeWidth="12" opacity="0.08" />
      <path d={path(charged)} fill="none" stroke="#e9ebe9" strokeWidth="6" opacity="0.16" />
      <path d={path(charged)} fill="none" stroke="#f3f4f6" strokeWidth="2.25" />
      {dots.map((d) => (
        <g key={d.t}>
          <line x1={x(d.t)} x2={x(d.t)} y1={y(0)} y2={y(charged(d.t))} stroke="rgb(255 255 255 / 0.12)" />
          <circle cx={x(d.t)} cy={y(d.hold)} r="5" fill="#07080a" stroke="#c9cdc9" strokeWidth="2" />
          <circle cx={x(d.t)} cy={y(d.hind)} r="5" fill="#07080a" stroke="#f2a65a" strokeWidth="2" />
          <circle cx={x(d.t)} cy={y(charged(d.t))} r="5.5" fill="#e9ebe9" />
          <text x={x(d.t) - 10} y={y(charged(d.t)) - 10} textAnchor="end" fontSize="12" fontWeight="600" fill="#f3f4f6">
            {charged(d.t).toFixed(3)}%
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Live volatility and the two prices it produces right now. */
export function LiveRate() {
  const { data } = useMarket(DEFAULT_MARKET);
  const ten = useMulliganPct(0);
  const hour = useMulliganPct(1);
  const rows: Array<[string, number | null]> = [
    ["10 min mulligan", ten],
    ["1 hour mulligan", hour],
  ];
  const max = Math.max(hour ?? 0, 0.01);
  return (
    <dl className="flex flex-col border-y border-border">
      <div className="flex h-11 items-center justify-between border-b border-border text-[13px]">
        <dt className="text-muted">Volatility right now</dt>
        <dd className="num text-text">{data?.market ? `${(data.market.sigmaDailyBps / 100).toFixed(2)}% a day` : "…"}</dd>
      </div>
      {rows.map(([label, pct]) => (
        <div key={label} className="flex h-11 items-center gap-4 border-b border-border text-[13px] last:border-b-0">
          <dt className="w-[128px] shrink-0 text-muted">{label}</dt>
          <div aria-hidden className="h-[3px] flex-1 bg-white/[0.06]">
            <div className="h-full bg-text transition-[width] duration-700" style={{ width: `${((pct ?? 0) / max) * 100}%` }} />
          </div>
          <dd className="num w-14 text-right text-text">{pct === null ? "…" : `${pct.toFixed(2)}%`}</dd>
        </div>
      ))}
    </dl>
  );
}

/** P&L against price move for a $1,000 5x position: plain perp vs the same trade with a 1-hour mulligan (live price). */
export function PayoffChart() {
  const q = useLiveQuote({ collateralUsd: 200, leverageX10: 50, windowIndex: 1 });
  const W = 520;
  const H = 250;
  const maxM = 6;
  const maxY = 70;
  const size = 1000;
  const fees = q ? (Number(q.openFee) + Number(q.closeFeeEstimate)) / 1e6 : 1.2;
  const cost = q ? fees + Number(q.mulliganPremium) / 1e6 : null;
  const x = (m: number) => ((m + maxM) / (2 * maxM)) * W;
  const y = (v: number) => H / 2 - (v / maxY) * (H / 2 - 14);
  const plain = (m: number) => (size * m) / 100 - fees;
  const floor = cost === null ? 0 : -cost;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Profit and loss with and without a one hour mulligan">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.14)" />
      <line x1={x(0)} x2={x(0)} y1="8" y2={H - 8} stroke="rgb(255 255 255 / 0.08)" strokeDasharray="3 5" />
      <text x={x(0) + 6} y={H - 10} fontSize="10.5" fill="#6b7069">entry</text>
      <text x={6} y={H - 10} fontSize="10.5" fill="#6b7069">SOL −6%</text>
      <text x={W - 6} y={H - 10} fontSize="10.5" textAnchor="end" fill="#6b7069">+6%</text>
      {cost !== null ? <polygon points={`${x(-maxM)},${y(plain(-maxM))} ${x(-cost / 10 + fees / 10)},${y(floor)} ${x(-maxM)},${y(floor)}`} fill="rgb(255 255 255 / 0.1)" /> : null}
      <path d={`M${x(-maxM)},${y(plain(-maxM))} L${x(maxM)},${y(plain(maxM))}`} stroke="#9aa39c" strokeWidth="1.75" strokeDasharray="5 5" fill="none" />
      {cost !== null ? (
        <>
          <path d={`M${x(-maxM)},${y(floor)} L${x(0)},${y(floor)} L${x(maxM)},${y(plain(maxM) - (cost - fees))}`} stroke="#e9ebe9" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
          <text x={x(-maxM) + 8} y={y(floor) - 9} fontSize="12" fontWeight="600" fill="#f3f4f6">
            −${cost.toFixed(2)} at worst
          </text>
        </>
      ) : null}
      <text x={x(-4.4)} y={y(plain(-4.4)) + 20} fontSize="11.5" fill="#9aa39c">
        −${Math.abs(plain(-maxM)).toFixed(0)} without it
      </text>
    </svg>
  );
}

/** Per $1,000 of mulligan sold in the backtest: what came in, what went out on average. */
export function PoolEdge({ markup }: { markup: number }) {
  return (
    <div className="flex flex-col gap-6">
      {BACKTEST.windows.map((w) => {
        const collected = fairMulliganPct(BACKTEST.measuredSigmaDaily, w.seconds) * markup * 10;
        const paid = Math.max(w.holdToEnd.long, w.holdToEnd.short) * 10;
        const hind = Math.max(w.perfectTiming.long, w.perfectTiming.short) * 10;
        return (
          <div key={w.seconds} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="text-muted">{w.label} mulligan, per $1,000 of position</span>
              <span className="num font-medium text-accent">keeps ${(collected - paid).toFixed(2)}</span>
            </div>
            <div className="relative h-3 rounded-full bg-accent/30">
              <div className="absolute inset-y-0 left-0 rounded-full bg-white/70" style={{ width: `${(paid / collected) * 100}%` }} />
              <span className="absolute -inset-y-1 w-0.5 rounded-full bg-[#f2a65a]" style={{ left: `${(hind / collected) * 100}%` }} />
            </div>
            <div className="num flex justify-between text-[12px]">
              <span className="text-[#c9cdc9]">${paid.toFixed(2)} refunded</span>
              <span className="text-accent">${collected.toFixed(2)} collected</span>
            </div>
          </div>
        );
      })}
      <p className="text-[12px] leading-relaxed text-faint">
        Average over every 1-minute entry, {BACKTEST.window}. The orange tick is the refund with perfect hindsight. One market regime; a sharp one-way
        move can still cost the pool.
      </p>
    </div>
  );
}


/** Largest single-day liquidation totals named in the Decrypt report. One square is $100 million. */
const RECORD_DAYS = [
  { label: "2020", note: "Covid crash", billions: 1.2 },
  { label: "2022", note: "Previous shock", billions: 1.6 },
  { label: "Oct 10 to 11, 2025", note: "The record", billions: 19.13 },
] as const;
const LONGS_BILLIONS = 16.8;
const ROWS = 10;

/** Unit chart: every square is $100M liquidated. The record day dwarfs the two before it. */
export function LiquidationUnits({ cite, citeLongs }: { cite: ReactNode; citeLongs: ReactNode }) {
  // Replays every time the chart comes back into view, from either direction.
  const unitsRef = useRef<HTMLDivElement>(null);
  const unitsShown = useInView(unitsRef, { amount: 0.35 });
  const base = RECORD_DAYS.map((d, gi) => {
    const units = Math.round(d.billions * 10);
    return { ...d, units, cols: Math.ceil(units / ROWS), record: gi === RECORD_DAYS.length - 1 };
  });
  const groups = base.map((g, gi) => ({
    ...g,
    longs: g.record ? Math.round(LONGS_BILLIONS * 10) : 0,
    // Columns drawn before this group, so the fill sweeps left to right across all three.
    offset: base.slice(0, gi).reduce((n, x) => n + x.cols + 1, 0),
  }));
  const record = groups[groups.length - 1]!;
  return (
    <div className="flex h-full flex-col gap-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-medium">Liquidated in one day, crypto-wide</h3>
        <span className="flex items-center gap-2 text-[12px] text-faint">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-white/40" />
          one square is $100 million
          {cite}
        </span>
      </div>
      <div ref={unitsRef} data-shown={unitsShown} className="units flex items-start gap-5 md:gap-7">
        {groups.map((g) => (
          <div key={g.label} className="flex min-w-0 flex-col gap-3" style={{ flexGrow: g.cols, flexBasis: 0 }}>
            {/* One SVG per group: 191 plain rects paint in one pass, no per-square shadows. */}
            <svg viewBox={`0 0 ${g.cols * 10} ${ROWS * 10}`} className="h-auto w-full" aria-hidden>
              {Array.from({ length: g.units }, (_, i) => (
                <rect
                  key={i}
                  x={Math.floor(i / ROWS) * 10}
                  y={(ROWS - 1 - (i % ROWS)) * 10}
                  width="8.6"
                  height="8.6"
                  rx="1.6"
                  fill={!g.record ? "rgb(255 255 255 / 0.35)" : i < g.longs ? "#f2545b" : "#f2a65a"}
                  style={{ transitionDelay: `${(g.offset + Math.floor(i / ROWS)) * 34 + (i % ROWS) * 12}ms` }}
                />
              ))}
            </svg>
            <div className="flex flex-col gap-0.5 whitespace-nowrap">
              <span className={cn("num font-medium tracking-[-0.03em]", g.record ? "text-[30px] leading-none text-text" : "text-[15px] text-[#c9cdc9]")}>${g.billions}B</span>
              <span className="text-[12px] text-faint">{g.record ? `${g.label} · ${g.note}` : g.label}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.07] pt-5 text-[13px]">
        <span className="flex items-center gap-2 text-[#c9cdc9]">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-[#f2545b]" />
          Longs, ${LONGS_BILLIONS}B
          {citeLongs}
        </span>
        <span className="flex items-center gap-2 text-[#c9cdc9]">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-[#f2a65a]" />
          Shorts, the other ${(record.billions - LONGS_BILLIONS).toFixed(1)}B
        </span>
        <span className="flex items-center gap-2 text-faint">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-white/35" />
          Earlier single-day highs
        </span>
        <span className="ml-auto num text-text">{Math.round(record.billions / groups[1]!.billions)}x the previous shock</span>
      </div>
    </div>
  );
}

/** Counts up once when scrolled into view. Short and bounded, so it never keeps the page busy. */
export function CountUp({ value, durationMs = 900 }: { value: number; durationMs?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  useEffect(() => {
    const el = ref.current;
    if (!inView || !el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      el.textContent = Math.round(value * (1 - (1 - t) ** 3)).toLocaleString("en-US");
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, durationMs]);
  return (
    <span ref={ref} className="tabular-nums">
      {value.toLocaleString("en-US")}
    </span>
  );
}
