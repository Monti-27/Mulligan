"use client";

import { useState } from "react";
import { noise, partial, stepped, toPath, type Point } from "./guide-chart";
import { Chip, ChipRow, Head, Stage, Tag } from "./guide-parts";
import { segment, useClock, useLoop } from "./use-loop";

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---------- 1. Trade price movement: a price line that keeps ticking forward ----------

const TICK_DX = 30;
const TICK_HEAD = 232;
const TICK_SPEED = 52;
/** A long, fixed random walk the ticker scrolls along. */
const WALK: number[] = (() => {
  const ys = [100];
  for (let k = 1; k < 3000; k++) {
    const prev = ys[k - 1]!;
    const pull = prev > 130 ? -1.2 : prev < 70 ? 1.2 : 0;
    const step = Math.round(noise(k) * 4 - 2 + pull) * 18;
    ys.push(Math.min(160, Math.max(40, prev + step)));
  }
  return ys;
})();

export function PriceScene() {
  const offset = useClock() * TICK_SPEED;
  const first = Math.max(0, Math.floor(offset / TICK_DX) - 1);
  const last = Math.floor((offset + TICK_HEAD) / TICK_DX) + 1;
  const vertices: Point[] = [];
  for (let k = first; k <= last; k++) vertices.push([k * TICK_DX - offset + 18, WALK[k % WALK.length]!]);
  const line = stepped(vertices);
  let head: Point = line[line.length - 1]!;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    if (ax <= TICK_HEAD && bx >= TICK_HEAD) {
      head = [TICK_HEAD, ay + ((by - ay) * (TICK_HEAD - ax)) / (bx - ax || 1)];
      break;
    }
  }
  return (
    <Stage label="SOL's price moving up and down">
      <clipPath id="guide-tick-clip">
        <rect x="0" y="0" width={TICK_HEAD} height="200" />
      </clipPath>
      <path className="guide-line guide-ticker" d={toPath(line)} clipPath="url(#guide-tick-clip)" />
      <Head x={head[0]} y={head[1]} />
    </Stage>
  );
}

// ---------- 2. Choose a direction: one past, two futures ----------

const PAST = stepped([[16, 132], [56, 124], [96, 130], [136, 108], [176, 112], [204, 98]]);
const UP = stepped([[204, 98], [230, 82], [256, 62], [284, 36]]);
const DOWN = stepped([[204, 98], [230, 114], [256, 136], [284, 160]]);
const SIDE_MS = 1.9;

export function DirectionScene() {
  const clock = useClock();
  const [picked, setPicked] = useState<{ long: boolean; at: number } | null>(null);
  const intro = segment(clock, 0, 1.1);
  const auto = clock < 1.1 ? 0 : Math.floor((clock - 1.1) / SIDE_MS);
  const long = picked ? picked.long : auto % 2 === 0;
  const since = picked ? clock - picked.at : clock < 1.1 ? 0 : (clock - 1.1) % SIDE_MS;
  const grow = clock < 1.1 ? 0 : segment(since, 0, 0.7);
  const chosen = partial(long ? UP : DOWN, grow);
  const pick = (value: boolean) => setPicked({ long: value, at: clock });
  return (
    <>
      <Stage label="A price line that could go up or down">
        <path className="guide-line" d={toPath(partial(PAST, intro).points)} />
        {intro >= 1 ? (
          <>
            <path className="guide-branch" data-tone="up" data-dim={!long} d={toPath(UP)} />
            <path className="guide-branch" data-tone="down" data-dim={long} d={toPath(DOWN)} />
            <path className="guide-line" data-tone={long ? "up" : "down"} d={toPath(chosen.points)} />
            {grow >= 1 ? <Tag x={292} y={long ? 36 : 160} tone={long ? "up" : "down"}>{long ? "+$2" : "−$2"}</Tag> : null}
          </>
        ) : null}
        <Head x={204} y={98} />
      </Stage>
      <ChipRow>
        <Chip wide on={long} onClick={() => pick(true)}>Long</Chip>
        <Chip wide on={!long} onClick={() => pick(false)}>Short</Chip>
      </ChipRow>
    </>
  );
}

// ---------- 3. Size up with leverage: same collateral, bigger swings ----------

const COLLATERAL = 100;

export function LeverageScene() {
  const phase = useLoop(5600, 0.7);
  const raw = 1 + 9 * (phase < 0.84 ? segment(phase, 0.14, 0.58) : 1 - segment(phase, 0.84, 1));
  const lev = Math.round(raw * 2) / 2;
  const size = COLLATERAL * lev;
  const swing = 4 + raw * 6.2;
  const pnl = size * 0.02;
  return (
    <>
      <Stage label="A bigger position makes the same move worth more">
        <line className="guide-level" x1="0" x2="320" y1="100" y2="100" />
        <Tag x={4} y={100}>ENTRY</Tag>
        <path className="guide-line" d={toPath(stepped([[60, 116], [100, 110], [140, 114], [180, 100]]))} />
        <path className="guide-line" data-tone="up" d={toPath(stepped([[180, 100], [214, 100 - swing * 0.5], [250, 100 - swing]]))} />
        <path className="guide-line" data-tone="down" d={toPath(stepped([[180, 100], [214, 100 + swing * 0.5], [250, 100 + swing]]))} />
        <Tag x={316} y={100 - swing} tone="up" anchor="end">{`+${usd(pnl)}`}</Tag>
        <Tag x={316} y={100 + swing} tone="down" anchor="end">{`−${usd(pnl)}`}</Tag>
        <Head x={180} y={100} />
      </Stage>
      <ChipRow>
        <Chip label="Value">{usd(COLLATERAL)}</Chip>
        <Chip label="Leverage" on>{`${lev.toFixed(1)}x`}</Chip>
        <Chip label="Size" on>{usd(size)}</Chip>
      </ChipRow>
      <div className="guide-slider" aria-hidden>
        <span style={{ width: `${((raw - 1) / 9) * 100}%` }} />
      </div>
      <div className="guide-ticks" aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => <i key={i} />)}
      </div>
    </>
  );
}

// ---------- 4. Take a mulligan: the window, the drop, the refund ----------

const ENTRY_Y = 76;
const PRE = stepped([[12, 94], [44, 100], [76, 86], [104, ENTRY_Y]]);
const POST = stepped([[104, ENTRY_Y], [134, 88], [162, 108], [190, 120], [218, 142], [246, 150]]);
const WINDOW_END = 296;

export function MulliganScene() {
  const phase = useLoop(8400, 0.9);
  const drawn = partial(POST, segment(phase, 0.06, 0.5));
  const pressed = phase >= 0.56;
  const refund = segment(phase, 0.62, 0.76);
  const loss = Math.round((drawn.head[1] - ENTRY_Y) * 0.6 * 100) / 100;
  const left = 600 - 214 * Math.min(1, phase / 0.56);
  const clock = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
  const area = `M104,${ENTRY_Y}${toPath(drawn.points).replace(/^M[^L]*/, "")}L${drawn.head[0].toFixed(1)},${ENTRY_Y}Z`;
  return (
    <>
      <Stage label="A losing trade taken back inside the mulligan window">
        <rect className="guide-window" x={104} y={14} width={WINDOW_END - 104} height={172} />
        <line className="guide-window-edge" x1={104} x2={104} y1={14} y2={186} />
        <line className="guide-window-edge" x1={WINDOW_END} x2={WINDOW_END} y1={14} y2={186} />
        <text className="guide-window-label" x={WINDOW_END - 6} y={180} textAnchor="end">MULLIGAN WINDOW</text>
        <line className="guide-level" x1="0" x2="320" y1={ENTRY_Y} y2={ENTRY_Y} />
        <Tag x={4} y={ENTRY_Y}>ENTRY</Tag>
        <path d={area} fill="url(#guide-hatch-down)" opacity={1 - refund} />
        <path className="guide-line" d={toPath(PRE)} />
        <path className="guide-line" data-tone={refund > 0.5 ? undefined : "down"} data-faded={refund > 0.5} d={toPath(drawn.points)} />
        <Head x={drawn.head[0]} y={drawn.head[1]} tone={refund > 0.5 ? "plain" : "down"} />
        {refund > 0.5 ? <Tag x={drawn.head[0] + 10} y={drawn.head[1]} tone="solid">CLOSED</Tag> : null}
      </Stage>
      <ChipRow>
        <Chip label="Window">{clock}</Chip>
        <Chip label={refund > 0.5 ? "Refunded" : "P&L"} tone={loss === 0 ? undefined : refund > 0.5 ? "up" : "down"}>
          {refund > 0.5 ? `+${usd(loss)}` : loss === 0 ? usd(0) : `−${usd(loss)}`}
        </Chip>
        <Chip label="Action" on={pressed}>
          <span className="guide-press" data-pressed={pressed && phase < 0.62}>Mulligan</span>
        </Chip>
      </ChipRow>
    </>
  );
}

// ---------- 5. Watch liquidation: more leverage, less room ----------

const LEVELS = [2, 5, 10] as const;
const LIQ_SLOT_S = 2.6;
const priceY = (price: number) => 58 + (100 - price) * 2.1;
const liqPrice = (lev: number) => 100 * (1 - 1 / lev) + 0.5;
const PATH5 = stepped([[12, 70], [46, 64], [80, 58], [112, 68], [144, 62], [176, 76], [208, 84], [240, 74], [272, 70]]);
const DIP_Y = 84;
const PATH5_SAFE = PATH5.filter(([x]) => x <= 176);
const PATH5_HIT = stepped([[176, 76], [208, DIP_Y]]);

export function LiquidationScene() {
  const clock = useClock();
  const [manual, setManual] = useState<{ index: number; at: number } | null>(null);
  const autoIndex = Math.floor(clock / LIQ_SLOT_S) % LEVELS.length;
  const index = manual ? manual.index : autoIndex;
  const since = manual ? clock - manual.at : clock % LIQ_SLOT_S;
  const prev = LEVELS[(index + LEVELS.length - 1) % LEVELS.length]!;
  const lev = LEVELS[index]!;
  const move = manual ? 1 : segment(since, 0, 0.7);
  const fromY = priceY(liqPrice(prev));
  const toY = priceY(liqPrice(lev));
  const liqY = manual ? toY : fromY + (toY - fromY) * move;
  const liquidated = move >= 1 && toY < DIP_Y;
  const intro = segment(clock, 0, 1.2);
  return (
    <>
      <Stage label="Higher leverage moves the liquidation price closer to entry">
        <rect x="0" y={liqY} width="320" height={200 - liqY} fill="url(#guide-liq-fade)" />
        <line className="guide-level" x1="0" x2="320" y1={58} y2={58} />
        <line className="guide-level" data-tone="down" x1="0" x2="320" y1={liqY} y2={liqY} />
        <Tag x={4} y={58} tone="solid">LONG</Tag>
        <Tag x={316} y={58} anchor="end">$100.00</Tag>
        <Tag x={4} y={liqY} tone="down">LIQ</Tag>
        <Tag x={316} y={liqY} tone="down" anchor="end">{usd(liqPrice(lev))}</Tag>
        {liquidated ? (
          <>
            <path className="guide-line" d={toPath(PATH5_SAFE)} />
            <path className="guide-line" data-tone="down" d={toPath(PATH5_HIT)} />
            <Head x={208} y={DIP_Y} tone="down" />
          </>
        ) : (
          <>
            <path className="guide-line" d={toPath(partial(PATH5, intro).points)} />
            <Head x={272} y={70} />
          </>
        )}
      </Stage>
      <ChipRow>
        {LEVELS.map((value, i) => (
          <Chip key={value} label={i === 0 ? "Leverage" : ""} on={value === lev} onClick={() => setManual({ index: i, at: clock })}>
            {`${value}x`}
          </Chip>
        ))}
        <Chip label="Status" tone={liquidated ? "down" : undefined}>{liquidated ? "Liquidated" : "Open"}</Chip>
      </ChipRow>
    </>
  );
}
