"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { ClientGate } from "@/components/ui/client-gate";
import { TradeScreen } from "@/features/trade/components/trade-screen";
import { TradeSkeleton } from "@/features/trade/components/trade-skeleton";

function SelectedMarket() {
  const segment = useSelectedLayoutSegment();
  return segment ? <TradeScreen symbol={segment.toUpperCase()} /> : null;
}

export default function TradeLayout({ children }: { children: ReactNode }) {
  return <>
    <ClientGate fallback={<TradeSkeleton />}>
      <SelectedMarket />
    </ClientGate>
    {children}
  </>;
}
