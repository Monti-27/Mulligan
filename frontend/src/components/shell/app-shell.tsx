"use client";

import { useState, type ReactNode } from "react";
import { PortalContainer } from "@/components/ui/portal-container";

export function AppShell({ children, terminal = false }: { children: ReactNode; terminal?: boolean }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <PortalContainer.Provider value={container}>
      <div ref={setContainer} className={`app-shell flex min-h-dvh flex-col bg-bg text-text${terminal ? " terminal-theme" : ""}`}>
        {children}
      </div>
    </PortalContainer.Provider>
  );
}
