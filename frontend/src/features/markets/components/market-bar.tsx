"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { AnimatedUsd, BpsFlow, PctFlow, PriceFlow, UsdFlow } from "@/components/ui/animated-number";
import { AnimatedSidebar } from "@/components/ui/animated-sidebar";
import { ArrowUpRight, BookOpen, ChevronDown, Layers, Shield } from "@/components/ui/icons";
import { TokenIcon } from "@/components/ui/token-icon";
import { usePool } from "@/features/pool/hooks/use-pool";
import { usePrice, usePriceHistory } from "@/features/price/hooks/use-price";
import { useMulliganPct } from "@/features/trade/hooks/use-live-quote";
import { formatBps, formatLeverage, formatUsd, priceFromE8 } from "@/lib/format";
import { marketMeta } from "@/lib/markets/registry";
import { useMarket, useMarkets } from "../hooks/use-markets";
import { windowStats } from "./window-stats";

function MarketPrice({ symbol, value }: { symbol: string; value: number }) {
  return <AnimatedUsd value={value} decimals={marketMeta(symbol)?.priceDecimals ?? 2} />;
}

function useMarketSummary(symbol: string) {
  const { tick } = usePrice(symbol);
  const day = usePriceHistory(symbol, "1h");
  const { data } = useMarket(symbol);
  const market = data?.market;
  const mark = tick?.price ?? (market?.markPriceE8 ? priceFromE8(market.markPriceE8) : null);
  const stats = day.data ? windowStats(day.data.candles, mark) : null;
  return { market, config: data?.config, mark, stats };
}

function Change({ value }: { value?: number }) {
  return value === undefined ? "–" : <PctFlow value={value} signed />;
}

export function MarketBar({ symbol }: { symbol: string }) {
  const { market, mark, stats } = useMarketSummary(symbol);
  return (
    <header className="chart-market">
      <h1><button className="chart-market-picker" type="button" aria-label={`Switch market, currently ${symbol}`} aria-haspopup="dialog"
        onClick={event => event.currentTarget.dispatchEvent(new Event("mulligan:open-market-search", { bubbles: true }))}>
        <TokenIcon asset={marketMeta(symbol)?.base} size={32} />
        {symbol}
        {market && <span className="market-leverage">{formatLeverage(market.maxLeverageX10)}</span>}
        <ChevronDown size={16} aria-hidden />
      </button></h1>
      <dl>
        <div><dt>Mark</dt><dd>{mark === null ? "–" : <MarketPrice symbol={symbol} value={mark} />}</dd></div>
        <div><dt>{stats?.hours ?? 24}h change</dt><dd className={stats && stats.change < 0 ? "text-down" : "text-up"}><Change value={stats?.changePct} /></dd></div>
      </dl>
    </header>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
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
  const { data: listings } = useMarkets();
  const pool = usePool();
  const ten = useMulliganPct(0, symbol);
  const hour = useMulliganPct(1, symbol);
  const hours = stats?.hours ?? 24;
  const rangePosition = stats && mark !== null && stats.high > stats.low ? Math.max(0, Math.min(100, 100 * (mark - stats.low) / (stats.high - stats.low))) : null;
  return (
    <AnimatedSidebar label="Market details" preferenceKey="mulligan.trade.marketSidebar">
      {(compactRail, expand, closeDrawer) => {
        const rail = { compact: compactRail, expand };
        return (
          <>
            <nav aria-label="Perpetual markets" className="border-b border-border p-1">
              {!compactRail && <div className="flex items-center justify-between px-2.5 pt-2 pb-1.5 text-xs text-muted"><span>Perpetuals</span><span>Mark price</span></div>}
              {listings?.markets.map((item) => {
                const meta = marketMeta(item.symbol);
                const active = symbol === item.symbol;
                return (
                  <Link key={item.symbol} href={`/trade/${encodeURIComponent(item.symbol)}`} scroll={false} onNavigate={closeDrawer}
                    aria-label={`Trade ${item.symbol}-PERP`} aria-current={active ? "page" : undefined}
                    title={compactRail ? `${item.symbol}-PERP` : undefined}
                    className={`flex min-h-9 items-center gap-2 rounded-md px-2 transition-colors hover:bg-surface-3 ${compactRail ? "justify-center" : ""} ${active ? "bg-surface-3 text-text" : "text-muted"}`}>
                    <TokenIcon asset={meta?.base} size={20} />
                    {!compactRail && <>
                      <span className="text-[13px] font-medium">{item.symbol}</span>
                      <span className="text-[10px] text-faint">{formatLeverage(item.maxLeverageX10)}</span>
                      <span className="num ml-auto text-[12px]">{item.markPriceE8 ? <PriceFlow e8={item.markPriceE8} decimals={meta?.priceDecimals} prefix="$" /> : "—"}</span>
                    </>}
                  </Link>
                );
              })}
            </nav>
            <RailSection {...rail} initiallyOpen label="Market overview" icon={<TokenIcon asset={marketMeta(symbol)?.base} size={20} />}>
              <div className="rail-quote">
                <strong>{symbol}</strong>
                <span className="num">{mark === null ? "–" : <MarketPrice symbol={symbol} value={mark} />}</span>
                <span className={stats && stats.change < 0 ? "text-down" : "text-up"}><Change value={stats?.changePct} /></span>
              </div>
              <dl>
                <Stat label={`${hours}h volume`} value={stats?.volumeUsd == null ? "–" : <AnimatedUsd value={stats.volumeUsd} compact />} />
                <Stat label="Long open interest" value={market ? <UsdFlow units={market.longOi} compact /> : "–"} />
                <Stat label="Short open interest" value={market ? <UsdFlow units={market.shortOi} compact /> : "–"} />
                <Stat label="Daily volatility" value={market ? <BpsFlow bps={market.sigmaDailyBps} /> : "–"} />
              </dl>
              <div className="mt-4 flex justify-between text-xs text-muted"><span>{hours}h low</span><span>{hours}h high</span></div>
              <div className="session-range">{rangePosition !== null && <i style={{ left: `${rangePosition}%` }} />}</div>
              <div className="num flex justify-between text-[13px]"><span>{stats ? <MarketPrice symbol={symbol} value={stats.low} /> : "–"}</span><span>{stats ? <MarketPrice symbol={symbol} value={stats.high} /> : "–"}</span></div>
            </RailSection>
            <RailSection {...rail} label="Loss protection" icon={<Shield size={18} />}>
              <dl>
                <Stat label="10 minute premium" value={ten === null ? "–" : <PctFlow value={ten} />} />
                <Stat label="1 hour premium" value={hour === null ? "–" : <PctFlow value={hour} />} />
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
                <Stat label="Total assets" value={pool.data ? <UsdFlow units={pool.data.totalAssets} /> : "–"} />
                <Stat label="Reserved" value={pool.data ? <UsdFlow units={pool.data.reserved} /> : "–"} />
                <Stat label="Premiums earned" value={pool.data ? <UsdFlow units={pool.data.premiumsEarned} /> : "–"} />
                <Stat label="Refunds paid" value={pool.data ? <UsdFlow units={pool.data.refundsPaid} /> : "–"} />
              </dl>
              <Link href="/pool" className="mt-4 inline-flex items-center gap-1 text-sm text-mulligan">Manage liquidity <ArrowUpRight aria-hidden className="size-4" /></Link>
            </RailSection>
          </>
        );
      }}
    </AnimatedSidebar>
  );
}
