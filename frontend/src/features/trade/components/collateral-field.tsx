"use client";

import { UsdFlow } from "@/components/ui/animated-number";
import { useId } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { TokenIcon } from "@/components/ui/token-icon";
import { ASSETS } from "@/lib/markets/registry";
import { toInputString } from "./ticket-math";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  balance: bigint | null;
  balanceLoading?: boolean;
  /** Max affordable collateral at the current leverage and mulligan choice. */
  max: bigint | null;
}

const SHARES = [25n, 50n, 75n] as const;

/** The amount: label and balance on one line, a plain input, quick sizes. */
export function CollateralField({ value, onChange, onBlur, error, balance, balanceLoading = false, max }: Props) {
  const id = useId();
  const set = (units: bigint) => onChange(toInputString(units));
  const showError = Boolean(error) && value !== "";
  return (
    <div className="collateral-field">
      <div className="ticket-label">
        <label htmlFor={id}>
          Collateral
        </label>
        <span id={`${id}-hint`} role={showError ? "alert" : undefined} className={showError ? "collateral-hint text-down" : "collateral-hint text-muted"}>
          {showError ? error : balanceLoading ? <Skeleton className="h-3 w-24" /> : <><UsdFlow units={balance ?? 0n} /> available</>}
        </span>
      </div>
      <div className="amount-input">
        <span className="text-[14px] text-faint">$</span>
        <input
          id={id}
          data-testid="ticket-collateral"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="0.00"
          value={value}
          aria-invalid={showError || undefined}
          aria-describedby={`${id}-hint`}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className="num min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
        />
        <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-muted">
          <TokenIcon asset={ASSETS.USDC} size={16} />
          USDC
        </span>
      </div>
      <div className="amount-presets">
        {SHARES.map((pct) => (
          <button key={String(pct)} type="button" data-selected={balance != null && value === toInputString(balance * pct / 100n)} disabled={!balance} onClick={() => balance && set((balance * pct) / 100n)}>
            {String(pct)}%
          </button>
        ))}
        <button type="button" data-selected={max != null && value === toInputString(max)} disabled={!max} onClick={() => max && set(max)}>
          Max
        </button>
      </div>
    </div>
  );
}
