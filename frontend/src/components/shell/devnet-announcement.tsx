"use client";

import { useEffect, useState } from "react";
import { X } from "@/components/ui/icons";

const dismissalKey = "mulligan.devnet-announcement.dismissed";

export function DevnetAnnouncement() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function sync() {
      try {
        setVisible(localStorage.getItem(dismissalKey) !== "1");
      } catch {
        setVisible(true);
      }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === dismissalKey || event.key === null) sync();
    }
    sync();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(dismissalKey, "1");
    } catch {
      return;
    }
  }

  if (!visible) return null;

  return (
    <aside aria-label="Network announcement" className="devnet-announcement relative flex min-h-9 items-center justify-center border-b border-border-strong bg-surface-2 px-11 py-1.5 text-center font-sans text-[13px] leading-5 font-medium text-text">
      <p>Mulligan is currently available only on Solana devnet. Trades use test USDC.</p>
      <button type="button" aria-label="Dismiss network announcement" onClick={dismiss}
        className="absolute inset-y-0 right-1 grid w-9 cursor-pointer place-items-center rounded-control text-muted hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2">
        <X size={16} aria-hidden />
      </button>
    </aside>
  );
}
