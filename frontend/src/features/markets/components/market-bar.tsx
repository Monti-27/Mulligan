"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { AnimatedSidebar } from "@/components/ui/animated-sidebar";
import { ArrowUpRight, BookOpen, ChevronDown, Layers, Shield } from "@/components/ui/icons";
import { TokenIcon } from "@/components/ui/token-icon";
import { usePool } from "@/features/pool/hooks/use-pool";
import { usePrice, usePriceHistory } from "@/features/price/hooks/use-price";
import { useMulliganPct } from "@/features/trade/hooks/use-live-quote";
import { formatBps, formatLeverage, formatUsd, priceFromE8 } from "@/lib/format";
import { marketMeta } from "@/lib/markets/registry";
import { useMarket } from "../hooks/use-markets";
import { windowStats } from "./window-stats";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const compact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });

function useMarketSummary(symbol: string) {
  const { tick } = usePrice(symbol);
  const day = usePriceHistory(symbol, "1h");
  const { data } = useMarket(symbol);
  const market = data?.market;
  const mark = tick?.price ?? (market?.markPriceE8 ? priceFromE8(market.markPriceE8) : null);
  const stats = day.data ? windowStats(day.data.candles, mark) : null;
  return { market, config: data?.config, mark, stats };
}

function changeLabel(change?: number) {
  if (change === undefined) return "–";
  return `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
}

export function MarketBar({ symbol }: { symbol: string }) {
  const { market, mark, stats } = useMarketSummary(symbol);
  return (
    <header className="chart-market">
      <TokenIcon asset={marketMeta(symbol)?.base} size={32} />
      <h1>{symbol}</h1>
      {market && <span className="market-leverage">{formatLeverage(market.maxLeverageX10)}</span>}
      <dl>
        <div><dt>Mark</dt><dd>{mark === null ? "–" : usd.format(mark)}</dd></div>
        <div><dt>{stats?.hours ?? 24}h change</dt><dd className={stats && stats.change < 0 ? "text-down" : "text-up"}>{changeLabel(stats?.changePct)}</dd></div>
      </dl>
    </header>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="market-stat"><dt>{label}</dt><dd className="num">{value}</dd></div>;
}

function RailSection({ label, icon, compact, expand, children, initiallyOpen = false }: {
  label: string;
  icon: ReactNode;
  compact: boolean;
  expand: () => void;
  children: ReactNode;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const id = useId();
  const visible = open && !compact;
  return (
    <section className="rail-section">
      <h3>
        <button type="button" className="rail-item" aria-label={label} title={compact ? label : undefined}
          aria-expanded={visible} aria-controls={id} onClick={() => {
            if (compact) expand();
            setOpen(compact || !open);
          }}>
          <span className="rail-icon" aria-hidden>{icon}</span>
          {!compact && <><span>{label}</span><ChevronDown className="rail-chevron" size={14} aria-hidden /></>}
        </button>
      </h3>
      <div id={id} hidden={!visible} className="rail-details">{children}</div>
    </section>
  );
}

export function MarketRail({ symbol }: { symbol: string }) {
  const { market, config, mark, stats } = useMarketSummary(symbol);
  const pool = usePool();
  const ten = useMulliganPct(0, symbol);
  const hour = useMulliganPct(1, symbol);
  const hours = stats?.hours ?? 24;
  const rangePosition = stats && mark !== null && stats.high > stats.low ? Math.max(0, Math.min(100, 100 * (mark - stats.low) / (stats.high - stats.low))) : null;
  return (
    <AnimatedSidebar label="Market details" preferenceKey="mulligan.trade.marketSidebar">
      {(compactRail, expand) => {
        const rail = { compact: compactRail, expand };
        return (
          <>
            <RailSection {...rail} initiallyOpen label="Market overview" icon={<TokenIcon asset={marketMeta(symbol)?.base} size={20} />}>
              <div className="rail-quote">
                <strong>{symbol}</strong>
                <span className="num">{mark === null ? "–" : usd.format(mark)}</span>
                <span className={stats && stats.change < 0 ? "text-down" : "text-up"}>{changeLabel(stats?.changePct)}</span>
              </div>
              <dl>
                <Stat label={`${hours}h volume`} value={stats?.volumeUsd == null ? "–" : compact.format(stats.volumeUsd)} />
                <Stat label="Long open interest" value={market ? formatUsd(market.longOi, { compact: true }) : "–"} />
                <Stat label="Short open interest" value={market ? formatUsd(market.shortOi, { compact: true }) : "–"} />
                <Stat label="Daily volatility" value={market ? formatBps(market.sigmaDailyBps) : "–"} />
              </dl>
              <div className="mt-4 flex justify-between text-xs text-muted"><span>{hours}h low</span><span>{hours}h high</span></div>
              <div className="session-range">{rangePosition !== null && <i style={{ left: `${rangePosition}%` }} />}</div>
              <div className="num flex justify-between text-[13px]"><span>{stats ? usd.format(stats.low) : "–"}</span><span>{stats ? usd.format(stats.high) : "–"}</span></div>
            </RailSection>
            <RailSection {...rail} label="Loss protection" icon={<Shield size={18} />}>
              <dl>
                <Stat label="10 minute premium" value={ten === null ? "–" : `${ten.toFixed(2)}%`} />
                <Stat label="1 hour premium" value={hour === null ? "–" : `${hour.toFixed(2)}%`} />
              </dl>
              <p className="mt-2 text-xs text-muted">Quoted as a share of position size.</p>
            </RailSection>
            <RailSection {...rail} label="Contract terms" icon={<BookOpen size={18} />}>
              <dl>
                <Stat label="Max position" value={market ? formatUsd(market.maxPositionUsd, { decimals: 0 }) : "–"} />
                <Stat label="Minimum collateral" value={market ? formatUsd(market.minCollateral) : "–"} />
                <Stat label="Open / close fees" value={config ? `${formatBps(config.openFeeBps)} / ${formatBps(config.closeFeeBps)}` : "–"} />
              </dl>
            </RailSection>
            <RailSection {...rail} label="Liquidity pool" icon={<Layers size={18} />}>
              <dl>
                <Stat label="Total assets" value={pool.data ? formatUsd(pool.data.totalAssets) : "–"} />
                <Stat label="Reserved" value={pool.data ? formatUsd(pool.data.reserved) : "–"} />
                <Stat label="Premiums earned" value={pool.data ? formatUsd(pool.data.premiumsEarned) : "–"} />
                <Stat label="Refunds paid" value={pool.data ? formatUsd(pool.data.refundsPaid) : "–"} />
              </dl>
              <Link href="/pool" className="mt-4 inline-flex items-center gap-1 text-sm text-mulligan">Manage liquidity <ArrowUpRight aria-hidden className="size-4" /></Link>
            </RailSection>
          </>
        );
      }}
    </AnimatedSidebar>
  );
}
