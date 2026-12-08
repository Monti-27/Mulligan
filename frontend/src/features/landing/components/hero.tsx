"use client";

import Link from "next/link";
import { useInView } from "motion/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { useQuery } from "@tanstack/react-query";
import type { FeedCandle } from "@/lib/market-data/types";
import { queryKeys } from "@/lib/query-keys";
import { usePrice } from "@/features/price/hooks/use-price";
import {
  useLiveQuote,
  useMulliganPct,
} from "@/features/trade/hooks/use-live-quote";
import { isLiveMode } from "@/lib/env";
import { usdFromBase } from "@/lib/format";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { FrameRow } from "./frame";

// ---------- lighting ----------

/** Soft spotlight falling from the top-left corner. */
export function Lighting({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${className ?? ""}`}
    >
      {/* Plain gradients, no blur filters: same light, a fraction of the paint cost. */}
      <div className="absolute -top-[22%] -left-[16%] h-[104%] w-[70%] bg-[radial-gradient(ellipse_at_24%_20%,rgb(200_204_210/0.42),rgb(140_144_152/0.22)_28%,rgb(70_72_78/0.08)_50%,transparent_68%)]" />
      <div className="absolute top-[calc(3%-110px)] left-[calc(9%-120px)] h-[350px] w-[700px] -rotate-[30deg] bg-[radial-gradient(closest-side,rgb(240_242_246/0.24),rgb(240_242_246/0.1)_50%,transparent)]" />
    </div>
  );
}

// ---------- the worst ten minutes ----------

const COLLATERAL = 200;
const LEVERAGE_X10 = 50;
const VB_W = 1000;
const VB_H = 300;
/** Diagonal red hatching for the marked window, the way a chart flags a stretch of time. */
const HATCH =
  "repeating-linear-gradient(-45deg, rgb(242 84 91 / 0.5) 0 1px, transparent 1px 6px)";
const clock = (t: number) =>
  new Date(t * 1000).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * Finds the ten minutes in the loaded day that hurt a long the most: entry at a 5-minute open,
 * exit at the lowest print of that candle and the next one. Everything shown comes from it.
 */
export function useWorstWindow() {
  const history = useQuery({
    queryKey: queryKeys.landingSolHistory(),
    queryFn: async ({ signal }): Promise<FeedCandle[]> => {
      const response = await fetch("/api/landing/sol-history", { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
      if (!response.ok) throw new Error("SOL price history unavailable");
      return response.json();
    },
    staleTime: 60_000,
    refetchInterval: 300_000,
    retry: 1,
  });
  const window = useMemo(() => {
    const candles = history.data;
    if (!candles?.length) return null;
    let at = 0;
    let worst = 0;
    for (let i = 0; i < candles.length - 1; i++) {
      const entry = candles[i]!.open;
      const low = Math.min(candles[i]!.low, candles[i + 1]!.low);
      const drop = (entry - low) / entry;
      if (drop > worst) {
        worst = drop;
        at = i;
      }
    }
    const closes = candles.map((c) => c.close);
    const lows = candles.map((c) => c.low);
    const min = Math.min(...lows);
    const max = Math.max(...candles.map((c) => c.high));
    const pad = (max - min) * 0.12 || 1;
    const x = (i: number) => (i / (candles.length - 1)) * VB_W;
    const y = (p: number) =>
      VB_H - ((p - (min - pad)) / (max - min + pad * 2)) * VB_H;
    const line = closes
      .map(
        (c, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(c).toFixed(1)}`,
      )
      .join("");
    const entry = candles[at]!.open;
    const low = Math.min(candles[at]!.low, candles[at + 1]!.low);
    const lo = min - pad;
    const span = max - min + pad * 2;
    return {
      line,
      pts: candles.map((c, i) => ({
        left: (x(i) / VB_W) * 100,
        top: (y(c.close) / VB_H) * 100,
        price: c.close,
        time: c.time,
      })),
      grid: [0.2, 0.5, 0.8].map((f) => ({
        top: f * 100,
        price: lo + span * (1 - f),
      })),
      entry,
      low,
      drop: worst,
      time: candles[at]!.time,
      band: {
        x0: (x(Math.max(0, at - 0.5)) / VB_W) * 100,
        x1: (x(Math.min(candles.length - 1, at + 1.5)) / VB_W) * 100,
      },
      entryPt: {
        left: (x(Math.max(0, at - 0.5)) / VB_W) * 100,
        top: (y(entry) / VB_H) * 100,
      },
      zoom: (() => {
        // Half an hour either side of the window, traced through each candle's open, extremes and close.
        const from = Math.max(0, at - 6);
        const to = Math.min(candles.length - 1, at + 7);
        const cs = candles.slice(from, to + 1);
        const zlo = Math.min(...cs.map((c) => c.low));
        const zhi = Math.max(...cs.map((c) => c.high));
        const zy = (v: number) => 14 + (1 - (v - zlo) / (zhi - zlo || 1)) * 72;
        const step = 200 / cs.length;
        const d = cs
          .flatMap((c, i) => {
            const mids = c.close < c.open ? [c.high, c.low] : [c.low, c.high];
            return [c.open, ...mids, c.close].map(
              (v, k) =>
                `${((i + k / 3) * step).toFixed(1)},${zy(v).toFixed(1)}`,
            );
          })
          .join("L");
        return {
          d: `M${d}`,
          x0: ((at - from) * step) / 2,
          x1: ((at - from + 2) * step) / 2,
          entryTop: zy(entry),
          lowTop: zy(low),
          end: candles[at + 1]!.time + 300,
        };
      })(),
      lowPt: {
        left: (x(Math.min(candles.length - 1, at + 1)) / VB_W) * 100,
        top: (y(low) / VB_H) * 100,
      },
    };
  }, [history.data]);
  return { window, loading: history.isLoading, retry: history.refetch };
}

function Outcome({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string | null;
  note: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 bg-bg px-6 py-6 text-left md:px-8">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd
        className={`num text-[30px] leading-none font-medium tracking-[-0.03em] ${tone ?? "text-text"}`}
      >
        {value ?? "Unavailable"}
      </dd>
      <dd className="text-[12.5px] leading-snug text-faint">{note}</dd>
    </div>
  );
}

/**
 * The marked ten minutes at a readable scale: an hour of price with the window hatched, and the
 * two prices that matter drawn as levels. Sits beside the day chart, never on top of it.
 */
function ZoomPanel({
  w,
  shown,
}: {
  w: NonNullable<ReturnType<typeof useWorstWindow>["window"]>;
  /** True once the day chart has finished drawing; the panel fades in after it. */
  shown: boolean;
}) {
  const z = w.zoom;
  return (
    <div
      className="flex h-[240px] flex-col transition-[opacity,filter] duration-1000 ease-out border-y border-border text-left lg:h-[340px] lg:border-l"
      style={{ opacity: shown ? 1 : 0, filter: shown ? "none" : "blur(6px)" }}
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-4">
        <span className="text-[12.5px] text-text">Those 10 minutes</span>
        <span className="num text-[11.5px] text-faint">
          {clock(w.time)} to {clock(z.end)}
        </span>
      </div>
      <div className="relative min-h-0 flex-1">
        <div
          aria-hidden
          className="absolute inset-y-0 border-x border-down/60 bg-down/[0.07]"
          style={{
            left: `${z.x0}%`,
            width: `${z.x1 - z.x0}%`,
            backgroundImage: HATCH,
          }}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-white/25"
          style={{ top: `${z.entryTop}%` }}
        />
        <div
          aria-hidden
          className="absolute inset-x-0 border-t border-dashed border-down/60"
          style={{ top: `${z.lowTop}%` }}
        />
        <svg
          viewBox="0 0 200 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          aria-hidden
        >
          <path
            d={z.d}
            fill="none"
            stroke="#e9ebe9"
            strokeWidth="1.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="num absolute right-3 -translate-y-[calc(100%+5px)] bg-bg px-1 py-0.5 text-[11px] leading-none text-muted"
          style={{ top: `${z.entryTop}%` }}
        >
          Entry ${w.entry.toFixed(2)}
        </span>
        <span
          className="num absolute left-3 -translate-y-[calc(100%+5px)] bg-bg px-1 py-0.5 text-[11px] leading-none text-down"
          style={{ top: `${z.lowTop}%` }}
        >
          Low ${w.low.toFixed(2)}
        </span>
      </div>
      <div className="flex h-12 shrink-0 items-center justify-between border-t border-border px-4">
        <span className="text-[12.5px] text-muted">Entry to low</span>
        <span className="num text-[15px] font-medium text-down">
          −{(w.drop * 100).toFixed(2)}%
        </span>
      </div>
    </div>
  );
}

/** Runs 0 to 1 once, starting when `on` turns true. Eased so the line slows into its last stretch. */
function useDraw(on: boolean, ms: number) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!on) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => setP(1));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    // Wait for the hero's own fade-in so the first stretch of the line is not drawn unseen.
    const t0 = performance.now() + 900;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      setP(1 - (1 - t) ** 2.2);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, ms]);
  return p;
}

/**
 * The hero's proof: the real last day of SOL, drawn left to right on load with its worst ten
 * minutes for a long marked, and what that stretch cost a 5x position with and without a mulligan
 * at today's price. Hover it to read any point.
 */
function WorstWindow() {
  const { window: w, loading, retry } = useWorstWindow();
  const q = useLiveQuote({
    collateralUsd: COLLATERAL,
    leverageX10: LEVERAGE_X10,
    windowIndex: 0,
  });
  const ref = useRef<HTMLDivElement>(null);
  const shown = useInView(ref, { once: true, amount: 0.05 });
  const p = useDraw(shown && w !== null, 3600);
  const [hover, setHover] = useState<number | null>(null);
  const size = (COLLATERAL * LEVERAGE_X10) / 10;
  const loss = w ? Math.min(COLLATERAL, size * w.drop) : null;
  const fees = q
    ? usdFromBase(BigInt(q.openFee) + BigInt(q.closeFeeEstimate))
    : null;
  const premium = q ? usdFromBase(BigInt(q.mulliganPremium)) : null;
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const mid = w ? (w.band.x0 + w.band.x1) / 2 : 0;
  const done = p >= 1;
  // The head of the line while it draws, then whatever the pointer is over.
  const headAt = w ? p * (w.pts.length - 1) : 0;
  const i0 = Math.floor(headAt);
  const a = w?.pts[i0];
  const b = w?.pts[Math.min((w?.pts.length ?? 1) - 1, i0 + 1)];
  const f = headAt - i0;
  const head =
    a && b
      ? {
          left: a.left + (b.left - a.left) * f,
          top: a.top + (b.top - a.top) * f,
          price: a.price + (b.price - a.price) * f,
          time: a.time,
        }
      : null;
  const point = w && done && hover !== null ? w.pts[hover]! : head;
  const marked = w ? p * 100 >= w.band.x1 : false;
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!w || !done) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setHover(Math.round(t * (w.pts.length - 1)));
  };
  const tagRight = point ? point.left > 82 : false;
  return (
    <div ref={ref} className="mx-auto mt-16 w-full max-w-[1120px] md:mt-24">
      <p className="max-w-[460px] pb-5 text-left text-[15px] leading-[1.5] text-muted">
        <span className="text-text">The worst 10 minutes to be long SOL</span>
        {w
          ? ` in the last day started at ${clock(w.time)} on Coinbase SOL-USD.`
          : " in the last day."}
      </p>
      {!w && !loading ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-8 text-left">
          <p className="text-sm text-muted">The last day of SOL prices is temporarily unavailable.</p>
          <button type="button" onClick={() => void retry()} className={buttonVariants({ variant: "outline", size: "sm" })}>Retry chart</button>
        </div>
      ) : (
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <div className="relative h-[260px] border-y border-border md:h-[340px]">
            {w ? (
              <>
                {w.grid.map((g) => (
                  <div
                    key={g.top}
                    aria-hidden
                    className="absolute inset-x-0 border-t border-dashed border-white/[0.05]"
                    style={{ top: `${g.top}%` }}
                  >
                    <span className="num absolute right-0 -top-[7px] w-12 bg-bg text-right text-[11px] leading-[14px] text-faint">
                      {g.price.toFixed(2)}
                    </span>
                  </div>
                ))}
                <div
                  className="absolute inset-y-0 right-14 left-0 touch-pan-y"
                  onPointerMove={onMove}
                  onPointerLeave={() => setHover(null)}
                >
                  <div
                    aria-hidden
                    className="absolute inset-y-0 -translate-x-1/2 border-x border-down/60 bg-down/[0.07] transition-opacity duration-500"
                    style={{
                      left: `${mid}%`,
                      width: `max(30px, ${(w.band.x1 - w.band.x0).toFixed(3)}%)`,
                      opacity: marked ? 1 : 0,
                      backgroundImage: HATCH,
                    }}
                  />
                  <svg
                    viewBox={`0 0 ${VB_W} ${VB_H}`}
                    preserveAspectRatio="none"
                    className="absolute inset-0 size-full"
                    style={{
                      clipPath: `inset(0 ${(100 - (head?.left ?? 0)).toFixed(3)}% 0 0)`,
                    }}
                    role="img"
                    aria-label="SOL price over the last day"
                  >
                    <path
                      d={w.line}
                      fill="none"
                      stroke="#e9ebe9"
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-500"
                    style={{ opacity: marked ? 1 : 0 }}
                  >
                    {/* The fall itself: a red drop from the entry price to the low, inside the band. */}
                    <span
                      aria-hidden
                      className="absolute w-px -translate-x-1/2 bg-down"
                      style={{
                        left: `${mid}%`,
                        top: `${w.entryPt.top}%`,
                        height: `${Math.max(0, w.lowPt.top - w.entryPt.top)}%`,
                      }}
                    />
                    <span
                      aria-hidden
                      className="absolute h-px w-2.5 -translate-x-1/2 bg-down"
                      style={{ left: `${mid}%`, top: `${w.entryPt.top}%` }}
                    />
                    <span
                      aria-hidden
                      className="absolute h-px w-2.5 -translate-x-1/2 bg-down"
                      style={{ left: `${mid}%`, top: `${w.lowPt.top}%` }}
                    />
                  </div>
                  {point && p > 0 ? (
                    <div className="pointer-events-none absolute inset-0">
                      {done && hover !== null ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-0 w-px bg-white/15"
                          style={{ left: `${point.left}%` }}
                        />
                      ) : null}
                      <span
                        aria-hidden
                        className="absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_rgb(255_255_255/0.12)]"
                        style={{ left: `${point.left}%`, top: `${point.top}%` }}
                      />
                      <span
                        className={`num absolute rounded-chip bg-text px-1.5 py-1 text-[11.5px] leading-none font-medium whitespace-nowrap text-bg ${tagRight ? "-translate-x-full" : ""}`}
                        style={{
                          left: `calc(${point.left}% + ${tagRight ? -12 : 12}px)`,
                          top: `clamp(4px, calc(${point.top}% - 30px), calc(100% - 26px))`,
                        }}
                      >
                        ${point.price.toFixed(2)}
                        {done && hover !== null ? (
                          <span className="ml-1.5 font-normal text-bg/60">
                            {clock(point.time)}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <Skeleton className="absolute inset-x-0 inset-y-6 rounded-control" />
            )}
          </div>
          <div className="num flex justify-between pt-2 pr-14 text-[11px] text-faint max-lg:pb-6">
            {w ? (
              [0, 0.25, 0.5, 0.75, 1].map((t) => (
                <span key={t}>
                  {clock(w.pts[Math.round(t * (w.pts.length - 1))]!.time)}
                </span>
              ))
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>
        {w ? (
          <ZoomPanel w={w} shown={done} />
        ) : (
          <Skeleton className="h-[240px] rounded-none lg:h-[340px]" />
        )}
      </div>
      )}
      <dl className="mt-6 grid gap-px border-y border-border bg-border md:grid-cols-3">
        <Outcome
          label="The trade"
          value={`$${COLLATERAL} at ${LEVERAGE_X10 / 10}x`}
          note={`A $${size.toLocaleString("en-US")} long opened at the start of those 10 minutes.`}
        />
        <Outcome
          label="Without a mulligan"
          value={loss !== null ? `−${usd(loss)}` : loading ? "Loading" : null}
          tone={loss !== null && loss > 0 ? "text-down" : "text-muted"}
          note={
            loss === null ? "Calculated from the entry price and the low during those 10 minutes." : loss >= COLLATERAL
              ? "Liquidated. The whole collateral is gone."
              : "Down at the low, and it is yours to keep."
          }
        />
        <Outcome
          label="With the 10 minute mulligan"
          value={premium !== null ? `−${usd(premium)}` : null}
          note={
            premium !== null && fees !== null
              ? `The price of the mulligan right now. The loss is refunded. Trading fees of ${usd(fees)} apply either way.`
              : "The price of the mulligan. The loss is refunded."
          }
        />
      </dl>
    </div>
  );
}

// ---------- hero ----------

const delay = (ms: number) =>
  ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;
const HEADLINE = ["The", "perp", "with", "a", "built-in", "mulligan."];

export function Hero() {
  return (
    <section className="relative overflow-x-clip px-6 pt-20 pb-14 text-center md:px-12 md:pt-28 md:pb-20">
      <h1
        aria-label={HEADLINE.join(" ")}
        className="mx-auto max-w-[900px] text-[46px] leading-[1.0] font-medium tracking-[-0.05em] text-white md:text-[84px]"
      >
        {HEADLINE.map((w, i) => (
          <span
            key={w}
            aria-hidden
            className="reveal-now inline-block whitespace-pre"
            style={delay(i * 110)}
          >
            {i < HEADLINE.length - 1 ? `${w} ` : w}
          </span>
        ))}
      </h1>
      <p
        className="reveal-now mx-auto mt-7 max-w-[520px] text-[17.5px] leading-[1.55] text-[#b9bdb9]"
        style={delay(750)}
      >
        Trade SOL with leverage. If the trade goes wrong in the first 10 minutes
        or 1 hour, take it back and the loss is refunded.
      </p>
      <div
        className="reveal-now mt-9 flex flex-wrap items-center justify-center gap-3"
        style={delay(950)}
      >
        <Link
          href={`/trade/${DEFAULT_MARKET}`}
          className={buttonVariants({ variant: "contrast", size: "lg" })}
        >
          {isLiveMode ? "Trade on devnet" : "Start paper trading"}
        </Link>
        <Link
          href="/how-it-works"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "border-white/20",
          })}
        >
          How it works
        </Link>
      </div>
      <div className="reveal-now" style={delay(1150)}>
        <WorstWindow />
      </div>
    </section>
  );
}

/** Four live numbers, one per grid cell, straight under the hero. */
function HeroStats() {
  const { tick } = usePrice(DEFAULT_MARKET);
  const { data } = useMarket(DEFAULT_MARKET);
  const ten = useMulliganPct(0);
  const hour = useMulliganPct(1);
  const cells: Array<[string, string, string]> = [
    ["SOL-PERP", tick ? `$${tick.price.toFixed(2)}` : "…", isLiveMode ? "Pyth oracle, live" : "Coinbase, live"],
    [
      "10 minute mulligan",
      ten !== null ? `${ten.toFixed(2)}%` : "…",
      "of position size",
    ],
    [
      "1 hour mulligan",
      hour !== null ? `${hour.toFixed(2)}%` : "…",
      "of position size",
    ],
    [
      "Volatility",
      data?.market ? `${(data.market.sigmaDailyBps / 100).toFixed(2)}%` : "…",
      "a day, measured live",
    ],
  ];
  return (
    <dl className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
      {cells.map(([label, value, note]) => (
        <div
          key={label}
          className="flex flex-col gap-2 bg-bg px-6 py-7 md:px-12"
        >
          <dt className="font-mono text-[11px] tracking-[0.1em] text-faint uppercase">
            {label}
          </dt>
          <dd className="num text-[28px] leading-none font-medium tracking-[-0.03em] text-text">
            {value}
          </dd>
          <dd className="text-[12.5px] text-muted">{note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Hero plus its row of live numbers. */
export function HeroBlock() {
  return (
    <>
      <Hero />
      <FrameRow>
        <HeroStats />
      </FrameRow>
    </>
  );
}
