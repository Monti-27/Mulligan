import { cn } from "@/components/ui/cn";

/** Thin indeterminate progress line for pending requests. */
export function PendingBar({ tone = "neutral", className }: { tone?: "neutral" | "mulligan"; className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden", className)}>
      <span className={cn("absolute inset-y-0 left-0 w-1/3 animate-shimmer", tone === "mulligan" ? "bg-mulligan" : "bg-text/60")} />
    </span>
  );
}
