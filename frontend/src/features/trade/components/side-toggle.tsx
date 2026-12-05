"use client";

import type { Side } from "@mulligan/schemas";
import { TrendDown, TrendUp } from "@/components/ui/icons";
import { ToggleGroup } from "radix-ui";

export function SideToggle({ value, onChange }: { value: Side; onChange: (side: Side) => void }) {
  return (
    <ToggleGroup.Root type="single" value={value} onValueChange={(v) => v && onChange(v as Side)} data-side={value} aria-label="Direction" className="exchange-tabs order-side">
      <ToggleGroup.Item value="long"><TrendUp aria-hidden size={16} />Long</ToggleGroup.Item>
      <ToggleGroup.Item value="short"><TrendDown aria-hidden size={16} />Short</ToggleGroup.Item>
    </ToggleGroup.Root>
  );
}
