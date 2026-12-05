"use client";

import Link from "next/link";
import { ArrowUpRight } from "@/components/ui/icons";
import { useUser } from "@/features/account/hooks/use-account";
import { ActivityTicker } from "@/features/feed/components/activity-ticker";
import { MarketRail } from "@/features/markets/components/market-bar";
import { useMarket } from "@/features/markets/hooks/use-markets";
import { usePool } from "@/features/pool/hooks/use-pool";
import { PositionsPanel } from "@/features/positions/components/positions-panel";
import { PriceChart } from "@/features/price/components/price-chart";
import { isLiveMode } from "@/lib/env";
import { formatBps, formatUsd } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { MobileTradeBar } from "./mobile-trade-bar";
import { OrderTicket } from "./order-ticket";
import { UnknownMarket } from "./unknown-market";

function AccountOverview() {
  const { wallet } = useSession();
  const user = useUser(wallet);
  const pool = usePool();
  return (
    <section className="terminal-panel terminal-account">
      <dl>
        <div className="market-stat"><dt>Available USDC</dt><dd>{user.data ? formatUsd(user.data.usdcBalance) : "–"}</dd></div>
        <div className="market-stat"><dt>Pool assets</dt><dd>{pool.data ? formatUsd(pool.data.totalAssets, { compact: true }) : "–"}</dd></div>
        <div className="market-stat"><dt>Pool utilization</dt><dd>{pool.data ? formatBps(pool.data.utilizationBps) : "–"}</dd></div>
      </dl>
      <Link href="/pool">View liquidity pool <ArrowUpRight aria-hidden className="size-4" /></Link>
    </section>
  );
}

export function TradeScreen({ symbol }: { symbol: string }) {
  const { data, isSuccess } = useMarket(symbol);
  if (isSuccess && !data.market) return <UnknownMarket symbol={symbol} />;
  return (
    <div className="trade-terminal">
      <div className="exchange-workspace">
        <MarketRail symbol={symbol} />
        <PriceChart symbol={symbol} />
        <div className="exchange-positions terminal-panel">
          <PositionsPanel symbol={symbol} className="min-h-0 flex-1" />
          {isLiveMode ? <ActivityTicker /> : null}
        </div>
        <aside className="exchange-order" aria-label="Order ticket">
          <section className="terminal-panel order-entry"><OrderTicket symbol={symbol} /></section>
          <AccountOverview />
        </aside>
      </div>
      <footer className="terminal-status">
        <span><i />{isLiveMode ? "Solana devnet" : "Paper trading"}</span>
        <nav aria-label="Trading resources"><Link href="/how-it-works">Trading guide</Link><Link href="/pricing">Pricing</Link><Link href="/faq">FAQ</Link></nav>
      </footer>
      <MobileTradeBar symbol={symbol} className="lg:hidden" />
    </div>
  );
}
