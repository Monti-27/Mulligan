import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { MobileNav } from "@/components/shell/mobile-nav";
import { TopNav } from "@/components/shell/top-nav";

export function AppFrame({ children, terminal }: { children: React.ReactNode; terminal?: boolean }) {
  return (
    <AppShell terminal={terminal}>
      <Suspense fallback={<div className="h-14 shrink-0 border-b border-border" />}>
        <TopNav terminal={terminal} />
      </Suspense>
      <main className="flex min-h-0 flex-1 flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</main>
      <Suspense fallback={null}>
        <MobileNav className="lg:hidden" />
      </Suspense>
    </AppShell>
  );
}
