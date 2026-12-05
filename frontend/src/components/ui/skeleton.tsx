import type { ComponentProps } from "react";
import { cn } from "./cn";

/**
 * Loading placeholder with a light sweep. Size it to the exact box of the content it stands in
 * for (same height, close width) so nothing shifts when the data lands.
 */
export function Skeleton({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative block overflow-hidden rounded-chip bg-white/[0.045]",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-skeleton after:bg-gradient-to-r after:from-transparent after:via-white/[0.09] after:to-transparent",
        "motion-reduce:after:animate-none",
        className,
      )}
      {...props}
    />
  );
}

/** Swaps a skeleton for content with a short fade, so loaded data never pops in. */
export function Loaded({ ready, skeleton, children, className }: { ready: boolean; skeleton: React.ReactNode; children: React.ReactNode; className?: string }) {
  if (!ready) return <>{skeleton}</>;
  return <span className={cn("animate-fade-in", className)}>{children}</span>;
}
