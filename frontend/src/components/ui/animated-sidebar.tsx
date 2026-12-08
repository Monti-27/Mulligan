"use client";

import { Dialog } from "radix-ui";
import { useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Sidebar, X } from "./icons";
import { PortalContainer } from "./portal-container";

type SidebarProps = {
  label: string;
  preferenceKey: string;
  children: (compact: boolean, expand: () => void, closeDrawer?: () => void) => ReactNode;
};

function subscribePreference(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("sidebar-preference", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("sidebar-preference", notify);
  };
}

export function AnimatedSidebar({ label, preferenceKey, children }: SidebarProps) {
  const [sessionOverride, setSessionOverride] = useState<boolean | null>(null);
  const stored = useSyncExternalStore(subscribePreference, () => {
    try {
      return localStorage.getItem(preferenceKey) === "expanded";
    } catch {
      return false;
    }
  }, () => false);
  const expanded = sessionOverride ?? stored;
  const [mobileOpen, setMobileOpen] = useState(false);
  const panelId = useId();
  const desktopTrigger = useRef<HTMLButtonElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const portal = useContext(PortalContainer);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function resize() {
      if (desktop.matches) setMobileOpen(false);
    }
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b") return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest("input, textarea, select"))) return;
      if (event.target instanceof HTMLElement && event.target.closest(".rail-drawer")) {
        event.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (document.querySelector('dialog[open], [role="dialog"][data-state="open"], [role="menu"]')) return;
      const trigger = desktop.matches ? desktopTrigger.current : mobileTrigger.current;
      if (!trigger?.getClientRects().length) return;
      event.preventDefault();
      trigger.focus();
      trigger.click();
    }
    desktop.addEventListener("change", resize);
    window.addEventListener("keydown", shortcut);
    return () => {
      desktop.removeEventListener("change", resize);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  function setDesktopOpen(open: boolean) {
    try {
      localStorage.setItem(preferenceKey, open ? "expanded" : "collapsed");
      setSessionOverride(null);
      window.dispatchEvent(new Event("sidebar-preference"));
    } catch {
      setSessionOverride(open);
    }
  }

  const action = expanded ? "Collapse market sidebar" : "Expand market sidebar";
  return (
    <>
      <aside className="market-rail terminal-panel" aria-label={label} data-expanded={expanded}>
        <button type="button" ref={desktopTrigger} className="rail-toggle" aria-label={action} title={action}
          aria-controls={panelId} aria-expanded={expanded} aria-keyshortcuts="Meta+B Control+B"
          onClick={() => setDesktopOpen(!expanded)}>
          <Sidebar size={18} aria-hidden />
          {expanded && <span>{label}</span>}
        </button>
        <div id={panelId} className="rail-scroll">{children(!expanded, () => setDesktopOpen(true))}</div>
      </aside>
      <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <Dialog.Trigger ref={mobileTrigger} className="rail-mobile-trigger terminal-panel">
          <Sidebar size={17} aria-hidden />{label}
        </Dialog.Trigger>
        <Dialog.Portal container={portal}>
          <Dialog.Overlay className="rail-scrim" />
          <Dialog.Content className="rail-drawer" aria-describedby={undefined}>
            <div className="rail-drawer-heading">
              <Dialog.Title>{label}</Dialog.Title>
              <Dialog.Close className="rail-close" aria-label="Close market sidebar"><X size={18} aria-hidden /></Dialog.Close>
            </div>
            <div className="rail-scroll">{children(false, () => setMobileOpen(true), () => setMobileOpen(false))}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
