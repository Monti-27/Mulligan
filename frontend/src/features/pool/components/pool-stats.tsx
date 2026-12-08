import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { isLiveMode, liveEnv } from "@/lib/env";
import type { Pool } from "@mulligan/schemas";
import { Coins, Layers, Shield } from "@/components/ui/icons";
import { minus } from "@/components/display";
import { formatUsd } from "@/lib/format";

type SeriesKey = "assets" | "premiums" | "refunds";
type Snapshot = { time: number } & Record<SeriesKey, string>;

function PoolTrend({ rows, series }: { rows: Snapshot[]; series: SeriesKey }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const values = rows.map(row => Number(row[series]));
    const min = Math.min(...values);
    const range = Math.max(...values) - min;
    const first = rows[0].time;
    const duration = rows[rows.length - 1].time - first;
    function draw() {
      if (!el || !ctx) return;
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = window.devicePixelRatio || 1;
      el.width = Math.round(width * ratio);
      el.height = Math.round(height * ratio);
      ctx.scale(ratio, ratio);
      ctx.beginPath();
      rows.forEach((row, i) => {
        const x = (row.time - first) / duration * width;
        const y = range ? 3 + (1 - (values[i] - min) / range) * (height - 6) : height / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      const color = getComputedStyle(el).color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, 0, 0, height);
      fill.addColorStop(0, color);
      fill.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = fill;
      ctx.fill();
    }
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rows, series]);
  return <canvas ref={canvas} className="pool-trend" aria-label={`Recorded ${series} trend over the last 24 hours`} role="img" />;
}

export function PoolStats({ pool }: { pool?: Pool }) {
  const { data } = useQuery({
    queryKey: ["pool-history", "24h"],
    enabled: isLiveMode,
    queryFn: async ({ signal }): Promise<{ snapshots: Snapshot[] }> => {
      const response = await fetch(liveEnv.apiUrl.replace(/\/+$/, "") + "/pool/history", { signal });
      if (!response.ok) throw new Error("Pool history unavailable");
      return response.json();
    },
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  const metrics = [
    { series: "assets", label: "Pool value", value: pool?.totalAssets, icon: Coins, hint: "LP-owned test USDC" },
    { series: "premiums", label: "Premiums earned", value: pool?.premiumsEarned, icon: Shield, hint: "Protection purchased" },
    { series: "refunds", label: "Refunds paid", value: pool?.refundsPaid, icon: Layers, hint: "Returned to traders" },
  ] as const;
  return <dl className="pool-metrics">{metrics.map(({ series, label, value, icon: Icon, hint }) => (
    <div className="pool-surface pool-metric" key={label}>
      <dt><Icon aria-hidden size={15} />{label}</dt>
      <dd>{value === undefined ? "—" : formatUsd(value)}</dd>
      <span>{hint}</span>
      {data && data.snapshots.length > 1 && <PoolTrend rows={data.snapshots} series={series} />}
    </div>
  ))}</dl>;
}

export function PoolAccounting({ pool }: { pool?: Pool }) {
  const rows = [
    ["Protection premiums", "Paid when traders buy a mulligan", pool?.premiumsEarned],
    ["Refunds paid", "Returned when traders use protection", pool?.refundsPaid],
    ["Trading fees", "Pool share of opening and closing fees", pool?.feesEarned],
  ] as const;
  const net = pool && BigInt(pool.premiumsEarned) - BigInt(pool.refundsPaid);
  return <section id="pool-accounting" className="pool-surface pool-ledger">
    <h2>Pool accounting</h2>
    <table><thead><tr><th scope="col">Cash flow</th><th scope="col">Total USDC</th></tr></thead><tbody>
      {rows.map(([label, hint, value]) => <tr key={label}><th scope="row">{label}<small>{hint}</small></th>
        <td>{value === undefined ? "—" : formatUsd(value)}</td></tr>)}
    </tbody><tfoot><tr><th scope="row">Net protection premiums<small>Premiums less refunds</small></th>
      <td className={net === undefined ? undefined : net < 0n ? "text-down" : net > 0n ? "text-up" : undefined}>{net === undefined ? "—" : minus(formatUsd(net, { signed: true }))}</td></tr></tfoot></table>
  </section>;
}
