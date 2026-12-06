"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePosition } from "@/features/positions/hooks/use-positions";
import { ReceiptStub } from "./receipt-stub";
import { isLiveMode } from "@/lib/env";

export function ReceiptSkeleton() {
  return <Skeleton className="h-[560px] w-full max-w-[420px] rounded-card" />;
}

export function ReceiptScreen({ address }: { address: string }) {
  const { data, isPending, isError } = usePosition(address);
  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
      {isPending ? (
        <ReceiptSkeleton />
      ) : isError || !data ? (
        <div className="flex max-w-sm flex-col items-center gap-2 text-center">
          <p className="text-[15px] font-medium">Receipt not found</p>
          <p className="text-muted">{isLiveMode ? "This position does not exist on this network, or it has not settled yet." : "Paper receipts live in the browser that made them. Open this link there, or make your own mulligan."}</p>
          <Button asChild variant="secondary" size="sm" className="mt-2">
            <Link href="/trade/SOL">Go to trading</Link>
          </Button>
        </div>
      ) : (
        <ReceiptStub position={data} />
      )}
    </div>
  );
}
