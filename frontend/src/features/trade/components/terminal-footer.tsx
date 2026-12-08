"use client";

import { onlineManager } from "@tanstack/react-query";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Search, XLogo } from "@/components/ui/icons";
import { TradingGuide } from "@/features/guide/trading-guide";
import { X_URL } from "@/lib/brand";
import { isLiveMode } from "@/lib/env";

function subscribeOnline(listener: () => void) {
  return onlineManager.subscribe(listener);
}

function MarketConnection({ status }: { status: "pending" | "error" | "success" }) {
  const online = useSyncExternalStore(subscribeOnline, () => onlineManager.isOnline(), () => true);
  const label = !online ? "Offline" : status === "success" ? "Online" : status === "error" ? "Unavailable" : "Connecting";
  return (
    <span className="terminal-connection" data-state={label}>
      <i role="img" aria-label={label === "Online" ? "Market API connected" : undefined} aria-hidden={label !== "Online"} />
      {label !== "Online" && label}
    </span>
  );
}

export function TerminalFooter({ status }: { status: "pending" | "error" | "success" }) {
  return (
    <footer className="terminal-status">
      <div className="terminal-tools">
        {isLiveMode ? <MarketConnection status={status} /> : <span className="terminal-connection">Paper trading</span>}
        <a href={X_URL} target="_blank" rel="noopener noreferrer" aria-label="Mulligan on X"><XLogo size={14} aria-hidden /></a>
      </div>
      <nav aria-label="Trading resources">
        <button type="button" className="terminal-find" aria-haspopup="dialog"
          onClick={() => window.dispatchEvent(new Event("mulligan:open-market-search"))}>
          <Search size={13} aria-hidden /> Markets <kbd>/</kbd>
        </button>
        <TradingGuide nudge />
        <Link href="/pricing">Pricing</Link>
        <Link href="/faq">FAQ</Link>
      </nav>
    </footer>
  );
}
