import Link from "next/link";
import { Button } from "@/components/ui/button";

export function UnknownMarket({ symbol }: { symbol: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center">
      <p className="text-[15px] font-medium">{symbol}-PERP is not listed</p>
      <p className="text-muted">Pick a market that exists.</p>
      <Button asChild variant="secondary" size="sm" className="mt-2">
        <Link href="/trade/SOL">Go to trading</Link>
      </Button>
    </div>
  );
}
