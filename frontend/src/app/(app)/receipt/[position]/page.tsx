import type { Metadata } from "next";
import { Suspense } from "react";
import { ClientGate } from "@/components/ui/client-gate";
import { ReceiptScreen, ReceiptSkeleton } from "@/features/positions/components/receipt-screen";

export const metadata: Metadata = {
  title: "Mulligan receipt",
  description: "A trade on Mulligan, rewound. The loss came back.",
};

function Fallback() {
  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">
      <ReceiptSkeleton />
    </div>
  );
}

export default function ReceiptPage({ params }: PageProps<"/receipt/[position]">) {
  return (
    <Suspense fallback={<Fallback />}>
      {params.then(({ position }) => (
        <ClientGate fallback={<Fallback />}>
          <ReceiptScreen address={position} />
        </ClientGate>
      ))}
    </Suspense>
  );
}
