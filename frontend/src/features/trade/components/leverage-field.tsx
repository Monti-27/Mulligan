"use client";

import { useId } from "react";
import { Slider } from "@/components/ui/slider";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { formatLeverage } from "@/lib/format";
import { leverageMarks } from "./ticket-math";

interface Props {
  value: number;
  onChange: (value: number) => void;
  minX10: number;
  maxX10: number;
}

export function LeverageField({ value, onChange, minX10, maxX10 }: Props) {
  const id = useId();
  const marks = leverageMarks(minX10, maxX10);
  return (
    <div className="leverage-field">
      <div className="ticket-label">
        <span id={id}>Leverage</span>
        <span className="leverage-value"><AnimatedNumber value={value / 10} format={{ maximumFractionDigits: 1 }} suffix="×" /></span>
      </div>
      <Slider
        className="leverage-slider" data-vaul-no-drag aria-labelledby={id} thumbLabel={`Leverage ${formatLeverage(value)}`}
        min={minX10} max={maxX10} step={10} value={[value]}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
      <div className="leverage-scale" aria-hidden>
        {maxX10 > minX10 && marks.map(mark => (
          <span key={mark} style={{ left: `${100 * (mark - minX10) / (maxX10 - minX10)}%` }}>{mark / 10}×</span>
        ))}
      </div>
    </div>
  );
}
