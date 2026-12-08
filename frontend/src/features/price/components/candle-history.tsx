import type { CSSProperties } from "react";
import type { Candle } from "@mulligan/schemas";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Resolution } from "@/lib/data/source";

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const percent = new Intl.NumberFormat("en-US", { style: "percent", signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function CandleHistory({ precision, candles, resolution, failed }: { precision: number; candles?: Candle[]; resolution: Resolution; failed: boolean }) {
  const latest = (candles?.slice(-36).reverse() ?? []).map(bar => ({ ...bar, move: bar.open ? (bar.close - bar.open) / bar.open : 0 }));
  const largest = Math.max(0, ...latest.map(bar => Math.abs(bar.move)));
  return (
    <Tabs defaultValue="closes" className="terminal-panel candle-tape">
      <TabsList aria-label="Candle data" className="exchange-tabs">
        <TabsTrigger value="closes">Candles</TabsTrigger><TabsTrigger value="range">High / low</TabsTrigger>
      </TabsList>
      {(["closes", "range"] as const).map(view => (
        <TabsContent key={view} value={view} className="tape-content">
          <table className="num">
            <thead><tr><th>Time</th><th>{view === "closes" ? "Close ($)" : "High ($)"}</th><th>{view === "closes" ? "Change" : "Low ($)"}</th></tr></thead>
            <tbody>{latest.map(bar => (
              <tr key={bar.time} className={bar.move < 0 ? "bar-down" : "bar-up"} style={view === "closes" && largest ? { "--bar-width": `${Math.abs(bar.move) / largest * 100}%` } as CSSProperties : undefined}>
                <td>{clock.format(bar.time * 1000)}</td>
                <td>{(view === "closes" ? bar.close : bar.high).toFixed(precision)}</td>
                <td>
                  <span>{view === "closes" ? percent.format(bar.move) : bar.low.toFixed(precision)}</span>
                </td>
              </tr>
            ))}</tbody>
          </table>
          {!latest.length && <p className="p-3 text-xs text-muted">{failed ? "History unavailable" : candles ? "No candles yet" : "Loading candles…"}</p>}
        </TabsContent>
      ))}
      <div className="tape-caption">{resolution} candles <span>Local time</span></div>
    </Tabs>
  );
}
