"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      gap={8}
      mobileOffset={{ bottom: 96 }}
      toastOptions={{
        classNames: {
          toast: "!rounded-card !bg-surface-2 !border-border !text-text !font-sans !text-[13px] !shadow-xl !shadow-black/40",
          description: "!text-muted",
          actionButton: "!bg-accent !text-on-accent",
        },
      }}
    />
  );
}
