"use client";

import { useContext } from "react";
import { PortalContainer } from "./portal-container";

import type { ComponentProps, ReactNode } from "react";
import { Drawer as Vaul } from "vaul";
import { cn } from "./cn";

export const Drawer = Vaul.Root;

/** Bottom sheet for mobile. Title is required for screen readers. */
export function DrawerContent({ title, className, children, ...props }: ComponentProps<typeof Vaul.Content> & { title: string; children: ReactNode }) {
  const container = useContext(PortalContainer);
  return (
    <Vaul.Portal container={container}>
      <Vaul.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" />
      <Vaul.Content
        className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-panel bg-surface outline-none hairline shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]", className)}
        {...props}
      >
        <div aria-hidden className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-border-strong" />
        <Vaul.Title className="sr-only">{title}</Vaul.Title>
        <Vaul.Description className="sr-only">{title}</Vaul.Description>
        <div className="overflow-y-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
      </Vaul.Content>
    </Vaul.Portal>
  );
}
