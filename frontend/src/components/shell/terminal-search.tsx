"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "@/components/ui/icons";
import { useMarkets } from "@/features/markets/hooks/use-markets";
import { marketMeta } from "@/lib/markets/registry";
import { NAV_GROUPS } from "./nav-items";

const pages = NAV_GROUPS.flatMap(group => group.items).filter(item => item.match !== "/trade");

export function TerminalSearch() {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { data } = useMarkets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const markets = (data?.markets ?? []).map(({ symbol }) => ({
    label: `${marketMeta(symbol)?.base.name ?? symbol} · ${symbol}-PERP`,
    href: `/trade/${encodeURIComponent(symbol)}`,
  }));
  const results = [...markets, ...pages].filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));

  function openSearch() {
    setOpen(true);
    dialog.current?.showModal();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || !trigger.current?.offsetWidth) return;
      if (document.querySelector("dialog[open], [role=dialog], [role=menu]") || (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select")))) return;
      event.preventDefault();
      openSearch();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <>
      <button ref={trigger} type="button" className="market-search-trigger" onClick={openSearch} aria-haspopup="dialog">
        <Search aria-hidden className="size-4" />Search markets and pages<kbd>/</kbd>
      </button>
      <dialog ref={dialog} aria-label="Search markets and pages" className="market-search-dialog" onClose={() => { setOpen(false); setQuery(""); }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            dialog.current?.close();
          }
        }}
        onClick={event => { if (event.currentTarget === event.target) dialog.current?.close(); }}>
        <div>
          <div className="flex items-center gap-3 border-b border-border p-3">
            <Search aria-hidden className="size-4 text-muted" />
            <input autoFocus type="search" aria-label="Search" placeholder="Search markets and pages" className="min-w-0 flex-1 bg-transparent text-sm" value={query} onChange={e => setQuery(e.target.value)} />
            <button aria-label="Close search" onClick={() => dialog.current?.close()}><X className="size-4" /></button>
          </div>
          <div className="p-1.5">
            {open && results.map(item => <Link key={item.href} href={item.href} onClick={() => dialog.current?.close()} className="block rounded-md px-3 py-2 text-sm hover:bg-surface-3 focus-visible:bg-surface-3">{item.label}</Link>)}
            {open && results.length === 0 && <p role="status" className="p-3 text-sm text-muted">No matching markets or pages.</p>}
          </div>
        </div>
      </dialog>
    </>
  );
}
