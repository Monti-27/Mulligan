import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientGate } from "@/components/ui/client-gate";
import { TradeScreen } from "@/features/trade/components/trade-screen";
import { TradeSkeleton } from "@/features/trade/components/trade-skeleton";

export const metadata: Metadata = { title: "Trade" };

export default function TradePage({ params }: PageProps<"/trade/[symbol]">) {
  return (
    <Suspense fallback={<TradeSkeleton />}>
      {params.then(({ symbol }) => (
        <ClientGate fallback={<TradeSkeleton />}>
          <TradeScreen symbol={symbol.toUpperCase()} />
        </ClientGate>
      ))}
    </Suspense>
  );
}
