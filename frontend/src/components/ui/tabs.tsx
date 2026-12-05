"use client";

import { Tabs as RadixTabs } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const Tabs = RadixTabs.Root;
export const TabsContent = RadixTabs.Content;

export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return <RadixTabs.List className={cn("flex items-center gap-1", className)} {...props} />;
}

/** Underline tab, the way a terminal does it. */
export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        "relative inline-flex h-10 items-center gap-1.5 px-1 text-[12.5px] font-medium text-muted transition-colors duration-150 hover:text-text",
        "data-[state=active]:text-text data-[state=active]:after:absolute data-[state=active]:after:inset-x-0 data-[state=active]:after:bottom-0 data-[state=active]:after:h-px data-[state=active]:after:bg-text",
        className,
      )}
      {...props}
    />
  );
}

export function TabCount({ children }: { children: number }) {
  return <span className="num rounded-chip bg-white/[0.06] px-1.5 py-px text-[11px] text-muted">{children}</span>;
}
