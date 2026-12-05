"use client";

import { useContext } from "react";
import { PortalContainer } from "./portal-container";

import { DropdownMenu as Radix } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const DropdownMenu = Radix.Root;
export const DropdownMenuTrigger = Radix.Trigger;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof Radix.Content>) {
  const container = useContext(PortalContainer);
  return (
    <Radix.Portal container={container}>
      <Radix.Content
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-52 rounded-control bg-surface-2 p-1 shadow-xl shadow-black/40 hairline animate-in fade-in-0 zoom-in-95 duration-150",
          className,
        )}
        {...props}
      />
    </Radix.Portal>
  );
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Radix.Item>) {
  return (
    <Radix.Item
      className={cn(
        "flex cursor-default items-center gap-2 rounded-chip px-2.5 py-2 text-[13px] text-text outline-none data-highlighted:bg-surface-3 data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:text-muted",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof Radix.Label>) {
  return <Radix.Label className={cn("px-2.5 pt-2 pb-1 text-[11.5px] text-muted", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Radix.Separator>) {
  return <Radix.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}
