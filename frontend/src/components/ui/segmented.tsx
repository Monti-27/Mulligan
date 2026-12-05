"use client";

import { ToggleGroup } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Single-select segmented control. Never deselects: clicking the active item keeps it. */
export function Segmented({
  value,
  onValueChange,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof ToggleGroup.Root>, "type" | "value" | "onValueChange" | "defaultValue"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => {
        if (v) onValueChange(v);
      }}
      className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-control p-1 well", className)}
      {...props}
    >
      {children}
    </ToggleGroup.Root>
  );
}

export function SegmentedItem({ className, ...props }: ComponentProps<typeof ToggleGroup.Item>) {
  return (
    <ToggleGroup.Item
      className={cn(
        "inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-chip px-2.5 text-[12.5px] font-medium text-muted transition-[color,background-color,box-shadow] duration-150 hover:text-text",
        "data-[state=on]:bg-surface-3 data-[state=on]:text-text data-[state=on]:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.4)]",
        className,
      )}
      {...props}
    />
  );
}
