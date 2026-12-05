"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Market, PublicConfig, Side } from "@mulligan/schemas";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useOpenPosition, useQuote } from "@/features/trade/hooks/use-trade";
import { parseUsdInput } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { CollateralField } from "./collateral-field";
import { LeverageField } from "./leverage-field";
import { SideToggle } from "./side-toggle";
import { TicketCta, type CtaState } from "./ticket-cta";
import { DEFAULT_SLIPPAGE_BPS, defaultLeverage, maxCollateral } from "./ticket-math";
import { buildTicketSchema, MULLIGAN_OFF, type TicketInput, type TicketOutput } from "./ticket-schema";
import { TicketFootnote, TicketSummary, TicketTotal } from "./ticket-summary";
import { MulliganPicker } from "./mulligan-picker";

interface Props {
  market: Market;
  config: PublicConfig;
  balance: bigint | null;
  balanceLoading: boolean;
  initialSide: Side;
  onSubmitted?: () => void;
}

const sideLabel = (s: Side) => (s === "long" ? "Long" : "Short");

export function TicketForm({ market, config, balance, balanceLoading, initialSide, onSubmitted }: Props) {
  const session = useSession();
  const [submitted, setSubmitted] = useState(false);
  const windows = market.mulliganWindows.filter((w) => w.enabled);
  const windowKey = windows.map((w) => w.index).join(",");
  const limits = useMemo(
    () => ({
      minCollateral: BigInt(market.minCollateral),
      maxPositionUsd: BigInt(market.maxPositionUsd),
      minLeverageX10: market.minLeverageX10,
      maxLeverageX10: market.maxLeverageX10,
      windowIndexes: windowKey ? windowKey.split(",").map(Number) : [],
      balance,
    }),
    [market.minCollateral, market.maxPositionUsd, market.minLeverageX10, market.maxLeverageX10, windowKey, balance],
  );
  const schema = useMemo(() => buildTicketSchema(limits), [limits]);
  const form = useForm<TicketInput, unknown, TicketOutput>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      side: initialSide,
      collateral: "",
      leverageX10: defaultLeverage(market.minLeverageX10, market.maxLeverageX10),
      mulligan: windows[0] ? String(windows[0].index) : MULLIGAN_OFF,
    },
  });
  const values = useWatch({ control: form.control });
  const side = values.side ?? initialSide;
  const leverageX10 = values.leverageX10 ?? market.minLeverageX10;
  const mulligan = values.mulligan ?? MULLIGAN_OFF;
  const collateralText = values.collateral ?? "";

  // Limits change with the balance: re-check what the user typed.
  useEffect(() => {
    if (form.getValues("collateral")) void form.trigger();
  }, [schema, form]);

  const update = <K extends keyof TicketInput>(name: K, value: TicketInput[K]) => {
    setSubmitted(false);
    form.setValue(name, value as never, { shouldDirty: true });
    void form.trigger();
  };

  const collateral = parseUsdInput(collateralText);
  const collateralKey = collateral !== null && collateral >= limits.minCollateral ? String(collateral) : null;
  const baseRequest = useMemo(
    () => (collateralKey ? { symbol: market.symbol, side, collateral: collateralKey, leverageX10 } : null),
    [collateralKey, market.symbol, side, leverageX10],
  );
  const quoteRequest = useMemo(
    () => (baseRequest ? { ...baseRequest, mulliganWindowIndex: mulligan === MULLIGAN_OFF ? null : Number(mulligan) } : null),
    [baseRequest, mulligan],
  );
  const quote = useQuote(quoteRequest);
  const open = useOpenPosition();
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS);

  useEffect(() => {
    if (!submitted) return;
    const timer = window.setTimeout(() => setSubmitted(false), 1400);
    return () => window.clearTimeout(timer);
  }, [submitted]);

  const max =
    balance !== null
      ? maxCollateral({
          balance,
          leverageX10,
          openFeeBps: config.openFeeBps,
          quoteSize: quote.data ? BigInt(quote.data.sizeUsd) : null,
          quotePremium: quote.data ? BigInt(quote.data.mulliganPremium) : null,
        })
      : null;

  const error = form.formState.errors.collateral?.message ?? form.formState.errors.leverageX10?.message ?? form.formState.errors.mulligan?.message;
  const q = quoteRequest && !quote.isPlaceholderData ? quote.data : undefined;

  const loadingEstimate = quoteRequest !== null && !q && !quote.isError;

  const cta: CtaState = (() => {
    if (config.paused) return { kind: "blocked", reason: "Trading is paused" };
    if (!session.authenticated) return { kind: "sign-in", onClick: session.login };
    if (balanceLoading) return { kind: "blocked", reason: "Loading balance…" };
    if (balance === 0n) return { kind: "faucet" };
    if (open.isPending) return { kind: "pending" };
    if (submitted && !collateralText) return { kind: "submitted" };
    if (collateralText.trim() === "") return { kind: "blocked", reason: "Enter collateral" };
    if (error) return { kind: "blocked", reason: error };
    if (quote.isError && quoteRequest) return { kind: "blocked", reason: quote.error.message };
    if (!q) return { kind: "blocked", reason: "Updating estimate…" };
    if (balance !== null && BigInt(q.totalCost) > balance) return { kind: "blocked", reason: "Not enough USDC for fees" };
    return { kind: "ready", label: `Place ${side} · ${market.symbol}` };
  })();

  const onSubmit = form.handleSubmit((out) => {
    if (cta.kind !== "ready") return;
    open.mutate(
      { symbol: market.symbol, ...out, slippageBps },
      {
        onSuccess: () => {
          toast.success(`${sideLabel(out.side)} ${market.symbol} submitted`, { description: "Fills at the first price after your request." });
          setSubmitted(true);
          form.setValue("collateral", "");
          onSubmitted?.();
        },
        onError: (e) => toast.error(e.message),
      },
    );
  });

  return (
    <form onSubmit={onSubmit} className="exchange-form" noValidate aria-label={`Trade ${market.symbol}`}>
      <SideToggle value={side} onChange={(v) => update("side", v)} />
      <div className="order-controls">
        <CollateralField
          value={collateralText}
          onChange={(v) => update("collateral", v)}
          onBlur={() => void form.trigger()}
          error={form.formState.errors.collateral?.message}
          balance={balance}
          balanceLoading={balanceLoading}
          max={max}
        />
        <LeverageField value={leverageX10} onChange={(v) => update("leverageX10", v)} minX10={market.minLeverageX10} maxX10={market.maxLeverageX10} />
        {windows.length > 0 ? <MulliganPicker value={mulligan} onChange={(v) => update("mulligan", v)} windows={windows} market={market} baseRequest={baseRequest} /> : null}
        <TicketSummary quote={q} loading={loadingEstimate} />
      </div>
      <div className="order-submit flex flex-col gap-2">
        <TicketTotal quote={q} loading={loadingEstimate} />
        <TicketCta state={cta} />
        <TicketFootnote slippageBps={slippageBps} onSlippageChange={setSlippageBps} />
      </div>
    </form>
  );
}
