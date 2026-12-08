"use client";

import type { Market, QuoteRequest, MulliganWindow } from "@mulligan/schemas";
import { motion, useReducedMotion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { useId } from "react";
import { formatWindow } from "@/components/display";
import { Info, Shield } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { useMulliganRatePct } from "@/features/markets/components/use-mulligan-rate";
import { useQuote } from "@/features/trade/hooks/use-trade";
import { PctFlow, UsdFlow } from "@/components/ui/animated-number";
import { MULLIGAN_OFF } from "./ticket-schema";

interface Props {
  value: string;
  onChange: (value: string) => void;
  windows: MulliganWindow[];
  market: Market;
  /** Quote request without the window; null while the form is incomplete. */
  baseRequest: Omit<QuoteRequest, "mulliganWindowIndex"> | null;
}

/** Live price for the typed size; before a size is typed, the price as a share of size. */
function WindowPrice({ baseRequest, index, market }: { baseRequest: Props["baseRequest"]; index: number; market: Market }) {
  const { data, isPlaceholderData } = useQuote(baseRequest ? { ...baseRequest, mulliganWindowIndex: index } : null);
  const pct = useMulliganRatePct(market, index);
  if (baseRequest && data && !isPlaceholderData) return <UsdFlow units={data.mulliganPremium} />;
  if (baseRequest || pct === null) return <Skeleton className="my-[3px] h-2.5 w-9" />;
  return <PctFlow value={pct} />;
}

export function MulliganPicker({ value, onChange, windows, market, baseRequest }: Props) {
  const id = useId();
  const reducedMotion = useReducedMotion();
  const indicator = (
    <motion.span
      aria-hidden className="protection-selection" layoutId={id} initial={false}
      transition={{ duration: reducedMotion ? 0 : 0.17, ease: [0.2, 0.8, 0.2, 1] }}
    />
  );
  return (
    <div className="protection-field">
      <span id={id} className="ticket-label protection-label">
        <Shield aria-hidden className="size-4 text-mulligan" /> Loss protection
        <Tooltip content="Take a mulligan inside the window and the trade's loss comes back, up to your collateral. You pay the price up front; if the trade wins, you keep the profit.">
          <button type="button" aria-label="What is a mulligan?" className="text-faint hover:text-text">
            <Info aria-hidden className="size-3.5" />
          </button>
        </Tooltip>
      </span>
      <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v)} aria-labelledby={id} className="protection-options">
        <ToggleGroup.Item value={MULLIGAN_OFF} aria-label="Off">
          {value === MULLIGAN_OFF && indicator}
          <span>Off</span><span className="premium-amount">No fee</span>
        </ToggleGroup.Item>
        {windows.map((w) => (
          <ToggleGroup.Item
            key={w.index}
            value={String(w.index)}
            aria-label={`Mulligan for ${formatWindow(w.seconds)}`}
          >
            {value === String(w.index) && indicator}
            <span className="leading-tight">{formatWindow(w.seconds)}</span>
            <span className="premium-amount">
              <WindowPrice baseRequest={baseRequest} index={w.index} market={market} />
            </span>
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  );
}
