"use client";

import { Button } from "@/components/ui/button";
import { ArrowRight, Check } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { FaucetButton } from "@/features/account/components/faucet-button";
import { isLiveMode } from "@/lib/env";

export type CtaState =
  | { kind: "sign-in"; onClick: () => void }
  | { kind: "faucet" }
  | { kind: "blocked"; reason: string }
  | { kind: "submitted" }
  | { kind: "pending" }
  | { kind: "ready"; label: string };

export function TicketCta({ state }: { state: CtaState }) {
  const base = "ticket-action";
  switch (state.kind) {
    case "sign-in":
      return (
        <Button variant="primary" size="lg" className={base} onClick={state.onClick}>
          {isLiveMode ? "Sign in to trade" : "Start paper trading"}
        </Button>
      );
    case "faucet":
      return <FaucetButton variant="primary" label="Get test USDC to trade" className={base} />;
    case "blocked":
      return (
        <Button variant="secondary" size="lg" className={`${base} font-medium text-muted`} disabled aria-disabled>
          {state.reason}
        </Button>
      );
    case "submitted":
      return <Button className={base} data-order-state="submitted" disabled><span role="status"><Check size={16} />Order submitted</span></Button>;
    case "pending":
      return (
        <Button variant="contrast" size="lg" className={base} data-order-state="pending" disabled>
          <span role="status"><Spinner />Submitting order…</span>
        </Button>
      );
    case "ready":
      return (
        <Button type="submit" variant="contrast" size="lg" className={base} data-testid="ticket-submit">
          {state.label}<ArrowRight aria-hidden size={16} />
        </Button>
      );
  }
}
