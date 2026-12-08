"use client";

import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, ChevronDown, Search, X } from "@/components/ui/icons";
import { TokenIcon } from "@/components/ui/token-icon";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { formatLeverage, priceFromE8, usdFromBase } from "@/lib/format";
import { referenceIds, type DirectoryResponse } from "@/lib/markets/directory";
import { marketMeta, type AssetMeta } from "@/lib/markets/registry";
import { NAV_GROUPS } from "./nav-items";

const pages = NAV_GROUPS.flatMap(group => group.items).filter(item => item.match !== "/trade");
const scopes = ["All", "Perpetuals", "Crypto", "xStocks"] as const;
type Scope = typeof scopes[number];
type Metric = "price" | "change" | "volume" | "interest";
type Row = {
  asset: AssetMeta;
  scope: Scope;
  href: string;
  leverage?: string;
} & Record<Metric, number | null>;

const columns: [Metric, string][] = [["price", "Price"], ["change", "Spot 24h"], ["volume", "Spot vol. 24h"], ["interest", "Open interest"]];
const compactUsd = new Intl.NumberFormat("en-US", { notation: "compact", style: "currency", currency: "USD", maximumFractionDigits: 2 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const smallUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumSignificantDigits: 4 });

function matchScore(row: Row, term: string) {
  const symbol = row.asset.symbol.toLowerCase();
  const name = row.asset.name.toLowerCase();
  if (symbol === term || name === term || (row.scope === "Perpetuals" && term === symbol + "-perp")) return 3;
  if (symbol.startsWith(term) || name.startsWith(term)) return 2;
  return name.includes(term) || symbol.includes(term) ? 1 : 0;
}

function metric(row: Row, key: Metric) {
  const value = row[key];
  if (value == null) return "—";
  if (key === "price") return (value > 0 && value < 1 ? smallUsd : usd).format(value);
  if (key === "change") return (value > 0 ? "+" : "") + value.toFixed(2) + "%";
  return compactUsd.format(value);
}

const directoryOptions = queryOptions({
  queryKey: ["market-directory"],
  queryFn: async ({ signal }): Promise<DirectoryResponse> => {
    const response = await fetch("/api/market-directory", { signal });
    if (!response.ok) throw new Error("Market directory unavailable");
    return response.json();
  },
  staleTime: 120_000,
  retry: 1,
});

function MarketResults({ close }: { close: () => void }) {
  const { data, isError: marketsFailed } = useMarkets();
  const directory = useQuery(directoryOptions);
  const pathname = usePathname();
  const currentSymbol = pathname.startsWith("/trade/") ? pathname.split("/").at(-1)?.toUpperCase() : undefined;
  const currentMarket = data?.markets.find(market => market.symbol === currentSymbol);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("All");
  const [index, setIndex] = useState(0);
  const [sort, setSort] = useState<{ key: Metric; direction: number }>();
  const references = directory.data?.assets ?? [];
  const activeIds = new Set(data?.markets.map(m => referenceIds[m.symbol]));
  const markets: Row[] = (data?.markets ?? []).map(m => {
    const quote = references.find(asset => asset.id === referenceIds[m.symbol]);
    return {
      asset: marketMeta(m.symbol)?.base ?? quote ?? { name: m.symbol, symbol: m.symbol, icon: "" },
      scope: "Perpetuals", leverage: formatLeverage(m.maxLeverageX10),
      href: "/trade/" + encodeURIComponent(m.symbol),
      price: m.markPriceE8 ? priceFromE8(m.markPriceE8) : null,
      change: quote?.change ?? null, volume: quote?.volume ?? null,
      interest: usdFromBase(BigInt(m.longOi) + BigInt(m.shortOi)),
    };
  });
  const spots: Row[] = references.filter(asset => scope === "Crypto" || !activeIds.has(asset.id)).map(asset => ({
    asset, scope: asset.group === "crypto" ? "Crypto" : "xStocks",
    href: "https://www.coingecko.com/en/coins/" + encodeURIComponent(asset.id),
    price: asset.price, change: asset.change, volume: asset.volume, interest: null,
  }));
  const term = query.trim().toLowerCase();
  const rows = [...markets, ...spots].filter(row => (scope === "All" || row.scope === scope) && (!term || matchScore(row, term))).sort((a, b) => {
    if (term) {
      const relevance = matchScore(b, term) - matchScore(a, term);
      if (relevance) return relevance;
    }
    if (sort) {
      const left = a[sort.key], right = b[sort.key];
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      return (left - right) * sort.direction;
    }
    if (!term && (a.href === pathname || b.href === pathname)) return Number(b.href === pathname) - Number(a.href === pathname);
    return Number(b.scope === "Perpetuals") - Number(a.scope === "Perpetuals") || (b.volume ?? -1) - (a.volume ?? -1);
  });
  const pageResults = scope === "All" && term ? pages.filter(page => page.label.toLowerCase().includes(term)) : [];
  const count = rows.length + pageResults.length;
  const active = Math.min(index, count - 1);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [scope, term, sort]);
  const missing = directory.data?.missing ?? [];
  const warning = directory.isError || (scope === "All" && missing.length > 0) || (scope === "Crypto" && missing.includes("crypto")) || (scope === "xStocks" && missing.includes("stocks"));
  function option(i: number) {
    return { role: "option", id: "market-result-" + i, "aria-selected": i === active, tabIndex: -1, onMouseMove: () => { if (i !== active) setIndex(i); }, onClick: close };
  }

  return <div className="market-picker">
    <div className="picker-head">
      {currentSymbol && <button className="chart-market-picker picker-current" onClick={close} aria-label="Close market picker">
        <TokenIcon asset={marketMeta(currentSymbol)?.base} size={32} />
        {currentSymbol}
        {currentMarket && <span className="market-leverage">{formatLeverage(currentMarket.maxLeverageX10)}</span>}
        <ChevronDown size={16} aria-hidden />
      </button>}
      <div className="picker-search">
      <Search size={20} aria-hidden />
      <input ref={input} role="combobox" aria-label="Search markets and pages" aria-autocomplete="list" aria-expanded="true"
        aria-controls="market-results" aria-activedescendant={active >= 0 ? "market-result-" + active : undefined}
        placeholder="Search markets" value={query} onChange={e => { setQuery(e.target.value); setIndex(0); }}
        onKeyDown={e => {
          if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.click();
          }
          if (count && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            const next = (active + (e.key === "ArrowDown" ? 1 : -1) + count) % count;
            setIndex(next);
            list.current?.children[next]?.scrollIntoView({ block: "nearest" });
          }
        }} />
      <button aria-label="Close search" onClick={close}><X size={18} /></button>
      </div>
    </div>
    <div className="picker-scopes" role="group" aria-label="Asset categories" style={{ "--scope-index": scopes.indexOf(scope), "--scope-count": scopes.length } as CSSProperties}>{scopes.map(item => <button key={item} aria-pressed={scope === item}
      onClick={() => { setScope(item); setIndex(0); input.current?.focus(); }}>{item}</button>)}</div>
    <div className="picker-grid picker-columns"><span>Market</span>{columns.map(([key, label]) => <button key={key} data-column={key}
      aria-label={'Sort by ' + label} onClick={() => { setSort({ key, direction: sort?.key === key ? -sort.direction : -1 }); setIndex(0); input.current?.focus(); }}>
      {label}{sort?.key === key ? sort.direction === -1 ? " ↓" : " ↑" : ""}
    </button>)}</div>
    <div ref={list} id="market-results" role="listbox" aria-label="Market results" className="picker-list" style={{ "--result-count": count } as CSSProperties}>
      {rows.map((row, i) => {
        const { asset } = row;
        const contents = <>
          <span className="picker-asset"><span className="picker-coin"><TokenIcon asset={asset} size={34} /></span><span className="picker-name">
            <strong>{asset.symbol}{row.leverage ? <small>{row.leverage}</small> : <ArrowUpRight size={12} aria-hidden />}</strong>
            <span>{asset.name}</span></span></span>
          {columns.map(([key]) => <span key={key} data-column={key}
            className={key === "change" && row.change ? row.change > 0 ? "text-up" : "text-down" : undefined}>{metric(row, key)}</span>)}
        </>;
        return row.scope === "Perpetuals"
          ? <Link key={row.href} {...option(i)} href={row.href} scroll={false} aria-current={pathname === row.href ? "page" : undefined} className="picker-grid picker-row">{contents}</Link>
          : <a key={row.href} {...option(i)} href={row.href} target="_blank" rel="noopener noreferrer" aria-label={asset.name + ", spot reference on CoinGecko, opens in a new tab"} className="picker-grid picker-row">{contents}</a>;
      })}
      {pageResults.map((page, i) => <Link key={page.href} {...option(rows.length + i)} href={page.href} className="picker-row picker-page"><page.icon size={16} />{page.label}<ArrowUpRight size={14} /></Link>)}
    </div>
    {count === 0 && <p className="picker-empty" role="status">{directory.isPending && scope !== "Perpetuals" ? "Loading assets…" : "No matches found."}</p>}
    {(warning || marketsFailed) && <p className="picker-status" role="status">{marketsFailed ? "Trading markets unavailable." : "Some spot data is unavailable."}</p>}
    <footer className="picker-footer"><span>Spot data by CoinGecko · ↗ Asset reference</span><span className="picker-keys"><kbd>↑</kbd><kbd>↓</kbd> Navigate <kbd>↵</kbd> Select <kbd>esc</kbd> Close</span></footer>
  </div>;
}

export function TerminalSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState(0);
  const client = useQueryClient();
  useEffect(() => {
    const timer = window.setTimeout(() => { void client.prefetchQuery(directoryOptions); }, 250);
    return () => window.clearTimeout(timer);
  }, [client]);
  const anchor = useRef<HTMLElement | null>(null);
  function place() {
    const panel = dialog.current;
    const source = anchor.current;
    if (!source || !panel) return;
    const chart = source.closest(".exchange-chart");
    const bounds = (chart ?? source).getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const top = Math.max(viewportTop, Math.min(bounds.top, viewportTop + viewportHeight - 180));
    const left = chart ? bounds.left : Math.max(8, Math.min(bounds.left, window.innerWidth - 328));
    panel.toggleAttribute("data-chart", Boolean(chart));
    panel.style.setProperty("--picker-left", left + "px");
    panel.style.setProperty("--picker-top", top + "px");
    if (chart) {
      panel.style.setProperty("--chart-width", bounds.width + "px");
      panel.style.setProperty("--chart-height", Math.min(bounds.height, viewportTop + viewportHeight - top) + "px");
    }
  }
  function show(source?: HTMLElement | Event) {
    if (!dialog.current || dialog.current.open) return;
    const target = source instanceof Event ? source.target : source;
    const ticker = document.querySelector<HTMLElement>(".chart-market .chart-market-picker");
    anchor.current = target instanceof HTMLElement && target.matches(".chart-market-picker") ? target
      : ticker?.getClientRects().length ? ticker
      : target instanceof HTMLElement ? target : document.querySelector(".market-search-trigger");
    place();
    dialog.current.showModal();
    setSession(value => value + 1);
  }
  function close() {
    dialog.current?.close();
  }

  useEffect(() => {
    if (!session || !anchor.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(anchor.current.closest(".exchange-chart") ?? anchor.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [session]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open], [role=dialog], [role=menu]") || (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select")))) return;
      event.preventDefault();
      show();
    }
    window.addEventListener("keydown", shortcut);
    window.addEventListener("mulligan:open-market-search", show);
    return () => {
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("mulligan:open-market-search", show);
    };
  }, []);

  return <>
    <button type="button" className="market-search-trigger" onClick={event => show(event.currentTarget)} aria-haspopup="dialog">
      <Search aria-hidden className="size-4" />Search markets and pages<kbd>/</kbd>
    </button>
    <dialog ref={dialog} aria-label="Search markets and pages" className="market-search-dialog" onClose={() => { if (!dialog.current?.open) setSession(0); }}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.currentTarget === event.target) close(); }}>
      {session > 0 && <MarketResults key={session} close={close} />}
    </dialog>
  </>;
}
