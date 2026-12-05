"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/** Large numeric input inside a well, with an optional prefix and a unit/token suffix. */
export function AmountInput({
  prefix,
  suffix,
  invalid,
  className,
  ...props
}: Omit<ComponentProps<"input">, "prefix"> & { prefix?: ReactNode; suffix?: ReactNode; invalid?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-12 items-center gap-2 px-3.5 well transition-colors duration-150 focus-within:border-border-strong hover:border-border-strong",
        invalid && "border-down/50 focus-within:border-down/70 hover:border-down/70",
        className,
      )}
    >
      {prefix ? <span className="num text-[18px] text-faint">{prefix}</span> : null}
      <input
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={invalid || undefined}
        className="num h-full min-w-0 flex-1 bg-transparent text-[20px] font-medium tracking-[-0.02em] text-text outline-none placeholder:text-faint"
        {...props}
      />
      {suffix ? <span className="shrink-0">{suffix}</span> : null}
    </div>
  );
}
