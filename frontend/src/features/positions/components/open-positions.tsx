"use client";

import type { Position } from "@mulligan/schemas";
import { cn } from "@/components/ui/cn";
import { POSITION_GRID, PositionRow } from "./position-row";
import { usePositionUi } from "./position-ui-store";
import { PositionsEmpty } from "./positions-empty";
import { MulliganMomentItem } from "./mulligan-moment-item";

const COLUMNS = ["Position", "Size", "Entry", "Mark", "Liq. price", "P&L (ROE)", "Mulligan", ""];

export function OpenPositions({ positions, balance }: { positions: Position[]; balance: bigint | null }) {
  const selected = usePositionUi((s) => s.selected);
  const select = usePositionUi((s) => s.select);
  const moments = usePositionUi((s) => s.moments);
  const focusAddress = positions.find((p) => p.address === selected)?.address ?? positions.find((p) => p.status === "open")?.address;

  return (
    <div className="flex flex-col">
      <div aria-hidden className={cn("sticky top-0 z-10 hidden h-8 lg:min-w-[760px] items-center gap-3 border-b border-border bg-surface-2 px-4 text-[11px] text-faint lg:grid", POSITION_GRID)}>
        {COLUMNS.map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </div>
      {positions.length === 0 ? <PositionsEmpty balance={balance} /> : (
        <div role="list" aria-label="Open positions" className="flex flex-col gap-2 p-2 lg:min-w-[760px] lg:gap-0 lg:p-0">
          {positions.map((p) => {
            const moment = moments[p.address];
            return (
              <div role="listitem" key={p.address}>
                {moment ? (
                  <MulliganMomentItem position={p} moment={moment} />
                ) : (
                  <PositionRow position={p} selected={p.address === focusAddress} onSelect={() => select(p.address)} />
                )}
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
