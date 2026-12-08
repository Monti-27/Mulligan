"use client";

import type { Side } from "@mulligan/schemas";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { OrderTicket } from "./order-ticket";

/** Sticky Long/Short bar on small screens; opens the ticket in a bottom sheet. */
export function MobileTradeBar({ symbol, className }: { symbol: string; className?: string }) {
  const [side, setSide] = useState<Side | null>(null);
  return (
    <>
      <div className={cn("fixed inset-x-0 bottom-[calc(var(--mobile-navigation-height)+var(--terminal-footer-height))] z-30 border-t border-border bg-bg/85 px-3 py-2.5 backdrop-blur-xl", className)}>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="long" size="lg" className="h-12 rounded-card text-[15px] font-semibold" onClick={() => setSide("long")} data-testid="mobile-long">
            Long
          </Button>
          <Button variant="short" size="lg" className="text-on-accent h-12 rounded-card text-[15px] font-semibold" onClick={() => setSide("short")} data-testid="mobile-short">
            Short
          </Button>
        </div>
      </div>
      <Drawer open={side !== null} onOpenChange={(open) => !open && setSide(null)}>
        <DrawerContent title={`Trade ${symbol}-PERP`}>
          {side ? <OrderTicket symbol={symbol} initialSide={side} onSubmitted={() => setSide(null)} /> : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}
