"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { APP_NAV, isActive } from "./nav-items";

/** Bottom tab bar on phones. */
export function MobileNav({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-border bg-chrome/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl",
        className,
      )}
    >
      {APP_NAV.map((item) => {
        const active = isActive(item, pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex h-14 flex-col items-center justify-center gap-1 text-[10.5px] font-medium text-faint", active && "text-text")}
          >
            <Icon className={cn("size-5", active && "text-accent")} strokeWidth={1.75} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
