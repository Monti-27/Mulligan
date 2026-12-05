import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/** Glass panel, the base surface of every screen. */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("panel", className)} {...props} />;
}

export function CardHeader({ className, ...props }: ComponentProps<"header">) {
  return <header className={cn("flex items-center justify-between gap-3 px-5 pt-4 pb-3", className)} {...props} />;
}

export function CardTitle({ className, icon, children, ...props }: ComponentProps<"h2"> & { icon?: ReactNode }) {
  return (
    <h2 className={cn("flex items-center gap-2 text-[14px] font-medium tracking-[-0.01em] text-text", className)} {...props}>
      {icon ? <span className="grid size-6 place-items-center rounded-chip bg-white/[0.05] text-muted hairline [&_svg]:size-3.5">{icon}</span> : null}
      {children}
    </h2>
  );
}
