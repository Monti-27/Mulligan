import type { ReactNode } from "react";
import { cn } from "./cn";

/** Label-over-value pair used in stat bars and tiles. */
export function Stat({
  label,
  children,
  className,
  align = "start",
  size = "sm",
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
  align?: "start" | "end";
  size?: "sm" | "lg";
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", align === "end" && "items-end", className)}>
      <span className="eyebrow truncate">{label}</span>
      <span className={cn("num truncate text-text", size === "lg" ? "text-[22px] font-medium tracking-[-0.02em]" : "text-[13.5px]")}>{children}</span>
    </div>
  );
}

/** One row of a key/value summary list. */
export function Row({ label, children, className, hint }: { label: ReactNode; children: ReactNode; className?: string; hint?: ReactNode }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 text-[12.5px]", className)}>
      <span className="flex items-center gap-1.5 text-muted">
        {label}
        {hint}
      </span>
      <span className="num text-right text-text">{children}</span>
    </div>
  );
}
