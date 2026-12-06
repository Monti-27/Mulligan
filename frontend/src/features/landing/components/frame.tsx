import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * The landing page frame: content lives between two vertical rails (the page container's
 * side borders). Each FrameRow draws a rule from screen edge to screen edge and a small cross
 * where it meets each rail, so every block reads as a cell of one grid.
 */
export function FrameRow({ children, className, cross = true }: { children?: ReactNode; className?: string; cross?: boolean }) {
  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className="pointer-events-none absolute top-0 left-1/2 h-px w-screen -translate-x-1/2 bg-border" />
      {cross ? (
        <>
          <Cross className="left-0" />
          <Cross className="left-full" />
        </>
      ) : null}
      {children}
    </div>
  );
}

function Cross({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute top-0 z-10 size-[13px] -translate-x-1/2 -translate-y-1/2", className)}>
      <span className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-faint/70" />
      <span className="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-faint/70" />
    </span>
  );
}

/** The page container: fixed max width with the two rails running the full height. */
export function FramePage({ children }: { children: ReactNode }) {
  return <main className="relative mx-auto min-h-dvh max-w-[1240px] border-x border-border">{children}</main>;
}
