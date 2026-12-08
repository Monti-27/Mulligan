import type { Pool } from "@mulligan/schemas";
import type { CSSProperties } from "react";
import { BpsFlow, UsdFlow } from "@/components/ui/animated-number";
import { formatBps } from "@/lib/format";

export function UtilizationMeter({ pool }: { pool?: Pool }) {
  const rows = [["Reserved for payouts", pool?.reserved], ["Trader collateral", pool?.collateralLocked], ["Pending escrow", pool?.escrow]] as const;
  return <section className="pool-surface pool-utilization">
    <h2>Pool utilization</h2>
    <div className="pool-gauge" role="meter" aria-label="Pool utilization" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={pool ? pool.utilizationBps / 100 : undefined} aria-valuetext={pool ? formatBps(pool.utilizationBps) : "Unavailable"}
      style={{ "--used": (Math.min(10000, pool?.utilizationBps ?? 0) * .018) + "deg", "--cap": ((pool?.maxUtilizationBps ?? 10000) * .018) + "deg" } as CSSProperties}>
      <strong>{pool ? <BpsFlow bps={pool.utilizationBps} /> : "—"}</strong>
      <small>{pool ? formatBps(pool.maxUtilizationBps) + " cap" : "Cap unavailable"}</small>
    </div>
    <dl>{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value === undefined ? "—" : <UsdFlow units={value} />}</dd></div>)}</dl>
  </section>;
}
