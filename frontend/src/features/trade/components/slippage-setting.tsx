"use client";

import { ChevronDown } from "@/components/ui/icons";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatBps } from "@/lib/format";
import { SLIPPAGE_PRESETS_BPS } from "./ticket-math";

export function SlippageSetting({ value, onChange, label }: { value: number; onChange: (bps: number) => void; label: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Max slippage ${label}. Change`}
        className="num -mr-1 inline-flex items-center gap-1 rounded-chip px-1 text-muted transition-colors hover:bg-white/[0.06]"
      >
        {label}
        <ChevronDown aria-hidden className="size-3.5 text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuLabel>Max slippage</DropdownMenuLabel>
        {SLIPPAGE_PRESETS_BPS.map((bps) => (
          <DropdownMenuItem key={bps} onSelect={() => onChange(bps)} className="num justify-between">
            {formatBps(bps)}
            {bps === value ? <span className="size-1.5 rounded-full bg-accent" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
