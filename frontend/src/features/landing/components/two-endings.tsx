"use client";

import { cn } from "@/components/ui/cn";
import { useLiveQuote } from "@/features/trade/hooks/use-live-quote";

/** Worked example: $200 at 5x, the same ten bad minutes with and without a 10-minute mulligan. */
const COLLATERAL = 200;
const LEVERAGE_X10 = 50;
const SIZE = (COLLATERAL * LEVERAGE_X10) / 10;
const WINDOW_S = 600;
const PATH = [
  { s: 0, t: "0:00", move: 0, note: "Long SOL, 5x" },
  { s: 160, t: "2:40", move: -0.012, note: "A headline hits" },
  { s: 310, t: "5:10", move: -0.024, note: "Your thesis is gone" },
  { s: 510, t: "8:30", move: -0.031, note: "You get out" },
] as const;
const EXIT = PATH[PATH.length - 1]!;
const LOSS = -EXIT.move * SIZE;

const usd = (v: number) => `${v < 0 ? "−" : v > 0 ? "+" : ""}$${Math.abs(v).toFixed(2)}`;

/** One P&L line that forks at the exit: the plain perp stays down, the mulligan snaps back. */
function ForkChart({ plainEnd, mulliganEnd }: { plainEnd: number; mulliganEnd: number }) {
  const W = 780;
  const H = 540;
  const pad = { l: 22, r: 176, t: 54, b: 58 };
  const x = (s: number) => pad.l + (s / WINDOW_S) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + ((6 - v) / 46) * (H - pad.t - pad.b);
  const pts = PATH.map((p) => [x(p.s), y(p.move * SIZE)] as const);
  const down = pts.map(([px, py], i) => `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const fx = x(EXIT.s);
  const fy = y(-LOSS);
  const endX = x(WINDOW_S);
  const red = `M${fx},${fy} L${x(528)},${y(plainEnd)} L${endX},${y(plainEnd)}`;
  const green = `M${fx},${fy} C${x(522)},${fy} ${x(524)},${y(mulliganEnd)} ${x(548)},${y(mulliganEnd)} L${endX},${y(mulliganEnd)}`;
  const gap = `M${fx},${fy} C${x(522)},${fy} ${x(524)},${y(mulliganEnd)} ${x(548)},${y(mulliganEnd)} L${endX},${y(mulliganEnd)} L${endX},${y(plainEnd)} L${x(528)},${y(plainEnd)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Profit and loss over ten minutes, with and without a mulligan">
      <defs>
        <linearGradient id="te-gap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9ebe9" stopOpacity="0.24" />
          <stop offset="1" stopColor="#e9ebe9" stopOpacity="0.03" />
        </linearGradient>
        <linearGradient id="te-loss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2545b" stopOpacity="0" />
          <stop offset="1" stopColor="#f2545b" stopOpacity="0.14" />
        </linearGradient>
      </defs>

      {/* the mulligan window */}
      <rect x={x(0)} y={pad.t - 26} width={endX - x(0)} height={H - pad.t - pad.b + 26} fill="rgb(255 255 255 / 0.015)" />
      <line x1={endX} x2={endX} y1={pad.t - 26} y2={H - pad.b} stroke="rgb(255 255 255 / 0.2)" strokeDasharray="3 5" />
      <text x={x(0) + 2} y={pad.t - 34} fontSize="11.5" fill="#6b7069">
        10-minute mulligan window
      </text>
      <text x={endX} y={pad.t - 34} fontSize="11.5" fill="#6b7069" textAnchor="end">
        closes 10:00
      </text>

      {/* entry line */}
      <line x1={x(0)} x2={W - 8} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.16)" strokeDasharray="2 5" />
      <text x={W - 8} y={y(0) - 8} fontSize="11.5" fill="#6b7069" textAnchor="end">
        Entry, $0.00
      </text>

      {/* the slide */}
      <path d={`${down} L${fx},${y(0)} L${x(0)},${y(0)} Z`} fill="url(#te-loss)" />
      <path d={down} fill="none" stroke="#f2545b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* two endings */}
      <path d={gap} fill="url(#te-gap)" />
      <path d={red} fill="none" stroke="#f2545b" strokeWidth="2.5" strokeLinejoin="round" />
      <path d={green} fill="none" stroke="#e9ebe9" strokeWidth="14" opacity="0.08" strokeLinecap="round" />
      <path d={green} fill="none" stroke="#e9ebe9" strokeWidth="7" opacity="0.18" strokeLinecap="round" />
      <path d={green} fill="none" stroke="#f3f4f6" strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round" />

      {/* events */}
      {PATH.map((p, i) => {
        const [px, py] = pts[i]!;
        const fork = i === PATH.length - 1;
        return (
          <g key={p.t}>
            <line x1={px} x2={px} y1={py} y2={H - pad.b} stroke="rgb(255 255 255 / 0.08)" />
            <text x={px} y={H - pad.b + 20} fontSize="11.5" fill="#9aa39c" textAnchor={i === 0 ? "start" : "middle"} fontFamily="var(--font-plex-mono), monospace">
              {p.t}
            </text>
            <text x={px} y={H - pad.b + 38} fontSize="12" fill="#c9cdc9" textAnchor={i === 0 ? "start" : "middle"}>
              {p.note}
            </text>
            {fork ? (
              <circle cx={px} cy={py} r="6" fill="none" stroke="#e9ebe9" strokeWidth="1.5">
                <animate attributeName="r" values="6;18" dur="1.8s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.8;0" dur="1.8s" repeatCount="indefinite" />
              </circle>
            ) : null}
            <circle cx={px} cy={py} r={fork ? 6 : 4.5} fill="#07080a" stroke={i === 0 ? "#e8eae8" : fork ? "#e9ebe9" : "#f2545b"} strokeWidth="2" />
            {i > 0 && !fork ? (
              <text x={px + 10} y={py - 10} fontSize="12" fill="#f2545b">
                {usd(p.move * SIZE)}
              </text>
            ) : null}
          </g>
        );
      })}
      <text x={fx - 12} y={fy + 22} fontSize="12" fill="#f2545b" textAnchor="end">
        {usd(-LOSS)}
      </text>

      {/* end labels */}
      <circle cx={endX} cy={y(mulliganEnd)} r="5" fill="#e9ebe9" />
      <circle cx={endX} cy={y(plainEnd)} r="5" fill="#f2545b" />
      <text x={endX + 14} y={y(mulliganEnd) - 4} fontSize="12" fill="#9aa39c">
        With mulligan
      </text>
      <text x={endX + 14} y={y(mulliganEnd) + 20} fontSize="22" fontWeight="600" fill="#f3f4f6" letterSpacing="-0.6">
        {usd(mulliganEnd)}
      </text>
      <text x={endX + 14} y={y(plainEnd) - 26} fontSize="12" fill="#9aa39c">
        Plain perp
      </text>
      <text x={endX + 14} y={y(plainEnd) - 2} fontSize="22" fontWeight="600" fill="#f2545b" letterSpacing="-0.6">
        {usd(plainEnd)}
      </text>
      <text x={(x(548) + endX) / 2} y={(y(mulliganEnd) + y(plainEnd)) / 2 + 4} fontSize="12" fill="#f3f4f6" textAnchor="middle">
        {usd(plainEnd - mulliganEnd).replace("−", "")} back
      </text>
    </svg>
  );
}

type Row = { label: string; value: number | null; tone?: "up" | "down" | "muted" };

function Receipt({ title, tag, rows, total, good }: { title: string; tag: string; rows: Row[]; total: number | null; good?: boolean }) {
  return (
    <div className="flex flex-1 flex-col bg-bg">
      <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border px-7 md:px-8">
        <h3 className="text-[15px] font-medium tracking-[-0.01em]">{title}</h3>
        <span className="num text-[12px] text-faint">{tag}</span>
      </div>
      <dl className="flex flex-col px-7 py-4 md:px-8">
        {rows.map((r) => (
          <div key={r.label} className="flex h-9 items-center justify-between gap-4 text-[13.5px]">
            <dt className="text-muted">{r.label}</dt>
            <dd className={cn("num", r.tone === "up" ? "text-up" : r.tone === "muted" ? "text-faint" : "text-text")}>{r.value === null ? "…" : r.value === 0 ? "$0.00" : usd(r.value)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex h-[72px] shrink-0 items-center justify-between gap-4 border-t border-border px-7 md:px-8">
        <span className="text-[13.5px] text-text">You end at</span>
        <span className={cn("num text-[28px] leading-none font-medium tracking-[-0.035em]", good ? "text-text" : "text-down")}>{total === null ? "…" : usd(total)}</span>
      </div>
    </div>
  );
}

export function TwoEndings() {
  const q = useLiveQuote({ collateralUsd: COLLATERAL, leverageX10: LEVERAGE_X10, windowIndex: 0 });
  const fees = q ? (Number(q.openFee) + Number(q.closeFeeEstimate)) / 1e6 : null;
  const premium = q ? Number(q.mulliganPremium) / 1e6 : null;
  const plainEnd = fees === null ? null : -(LOSS + fees);
  const mulliganEnd = fees === null || premium === null ? null : -(premium + fees);
  return (
    <div className="offscreen-skip grid gap-px border-t border-border bg-border lg:grid-cols-[1.55fr_1fr]">
      <div className="flex flex-col gap-5 bg-bg p-7 md:p-9">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-medium">Your P&L, minute by minute</h3>
          <span className="text-[12px] text-faint">Worked example · $200 collateral, 5x, $1,000 of SOL · mulligan priced live</span>
        </div>
        <ForkChart plainEnd={plainEnd ?? -(LOSS + 1.2)} mulliganEnd={mulliganEnd ?? -3} />
      </div>
      <div className="flex flex-col gap-px bg-border">
        <Receipt
          title="Plain perp"
          tag="closed at 8:30"
          total={plainEnd}
          rows={[
            { label: "Loss on the trade", value: -LOSS },
            { label: "Trading fees", value: fees === null ? null : -fees },
            { label: "Refund", value: 0, tone: "muted" },
          ]}
        />
        <Receipt
          good
          title="With a 10-minute mulligan"
          tag="mulligan at 8:30"
          total={mulliganEnd}
          rows={[
            { label: "Loss on the trade", value: -LOSS },
            { label: "Refund from the pool", value: LOSS, tone: "up" },
            { label: "Mulligan price, paid at open", value: premium === null ? null : -premium },
            { label: "Trading fees", value: fees === null ? null : -fees },
          ]}
        />
      </div>
    </div>
  );
}
