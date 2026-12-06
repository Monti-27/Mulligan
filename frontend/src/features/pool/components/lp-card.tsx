"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/ui/amount-input";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { toInputString } from "@/features/trade/components/ticket-math";
import { formatUsd, parseUsdInput } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { isLiveMode } from "@/lib/env";

interface Props {
  title: string;
  unit: string;
  /** Upper bound in base units (balance or withdrawable shares); null while unknown. */
  max: bigint | null;
  maxLabel: string;
  cta: string;
  pending: boolean;
  submit: (amount: string, opts: { onSuccess: () => void; onError: (e: Error) => void }) => void;
  successMessage: (amount: bigint) => string;
  /** Extra line under the input, e.g. "You receive ≈ $102.40". */
  preview?: (amount: bigint | null) => ReactNode;
  testId: string;
  /** How to show `max` (USDC by default; LP shares are plain units). */
  formatAmount?: (units: bigint) => string;
}

export function LpCard({ title, unit, max, maxLabel, cta, pending, submit, successMessage, preview, testId, formatAmount = (u) => formatUsd(u) }: Props) {
  const { authenticated, login } = useSession();
  const [value, setValue] = useState("");
  const amount = parseUsdInput(value);
  const error = value === "" ? null : amount === null ? "Enter a valid amount" : amount === 0n ? "Enter an amount" : max !== null && amount > max ? `Max ${formatAmount(max)}` : null;
  const canSubmit = authenticated && amount !== null && amount > 0n && !error && !pending;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authenticated) return login();
    if (!canSubmit || amount === null) return;
    submit(String(amount), {
      onSuccess: () => {
        toast.success(successMessage(amount));
        setValue("");
      },
      onError: (err) => toast.error(err.message),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <span className="text-[12px] text-muted">
          {maxLabel} <span className="num text-text">{max === null ? "–" : formatAmount(max)}</span>
        </span>
      </CardHeader>
      <form onSubmit={onSubmit} className="flex flex-col gap-3 px-4 pb-4" noValidate data-testid={testId}>
        <label className="sr-only" htmlFor={`${testId}-amount`}>
          {title} amount
        </label>
        <AmountInput
          id={`${testId}-amount`}
          placeholder="0.00"
          suffix={unit}
          value={value}
          invalid={Boolean(error)}
          onChange={(e) => setValue(e.target.value)}
        />
        <div className="flex min-h-4 items-center justify-between text-[11.5px]">
          <span className="text-down">{error}</span>
          <button
            type="button"
            className="rounded-[5px] text-muted hover:text-text disabled:opacity-40"
            disabled={!max}
            onClick={() => max && setValue(toInputString(max))}
          >
            Use max
          </button>
        </div>
        {preview ? <div className="text-[12px] text-muted">{preview(amount)}</div> : null}
        {authenticated ? (
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!canSubmit}>
            {pending ? <Spinner /> : null}
            {cta}
          </Button>
        ) : (
          <Button type="button" variant="primary" size="lg" className="w-full" onClick={login}>
            {isLiveMode ? `Sign in to ${title.toLowerCase()}` : "Start paper trading"}
          </Button>
        )}
      </form>
    </Card>
  );
}
