"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/brand/logo";
import { cn } from "@/components/ui/cn";
import { AccountButton } from "@/features/account/components/account-button";
import { BalanceChip } from "@/features/account/components/balance-chip";
import { HeaderFaucet } from "@/features/account/components/header-faucet";
import { TerminalSearch } from "./terminal-search";
import { ModeBadge } from "./mode-badge";
import { APP_NAV, isActive } from "./nav-items";

/** Terminal top bar: brand and sections on the left, the account cluster on the right. */
export function TopNav({ terminal }: { terminal?: boolean }) {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-6 border-b border-border bg-bg px-4">
      <Link href="/" aria-label="Mulligan home" className="shrink-0">
        <Wordmark size={14} />
      </Link>
      <nav aria-label="App" className="hidden h-full items-stretch gap-1 lg:flex">
        {APP_NAV.map((item) => {
          const active = isActive(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center px-3 text-[13.5px] transition-colors",
                active ? "text-text" : "text-muted hover:text-text",
                active && "after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-text",
              )}
            >
              {item.label}
            </Link>
          );
        })}
        <Link href="/how-it-works" className="flex items-center px-3 text-[13.5px] text-muted transition-colors hover:text-text">
          How it works
        </Link>
      </nav>
      {terminal && <TerminalSearch />}
      <div className="ml-auto flex items-center gap-2">
        <ModeBadge className="max-sm:hidden" />
        <HeaderFaucet />
        <BalanceChip />
        <AccountButton />
      </div>
    </header>
  );
}
