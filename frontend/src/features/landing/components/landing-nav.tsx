"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/brand/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ChevronDown, XLogo } from "@/components/ui/icons";
import { X_URL } from "@/lib/brand";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { siteNavigation } from "../content/navigation";
import { NavPrice } from "./nav-price";

export function LandingNav() {
  const segment = useSelectedLayoutSegment();
  const links = siteNavigation.map(({ href, label }) => (
    <Link key={href} href={href} aria-current={href === `/${segment}` ? "page" : undefined}
      className="text-[13.5px] text-text/90 transition-colors hover:text-white aria-[current=page]:underline aria-[current=page]:underline-offset-4">
      {label}
    </Link>
  ));
  return (
    <header className="sticky top-0 z-40 bg-bg/95">
      <div className="mx-auto grid h-[76px] max-w-[1240px] grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 md:px-8">
        <nav aria-label="Product information" className="hidden items-center gap-7 lg:flex">{links}</nav>
        <Link href="/" aria-label="Mulligan home" className="col-start-2 justify-self-center max-lg:col-start-1 max-lg:justify-self-start">
          <Wordmark size={16} />
        </Link>
        <div className="col-start-3 flex items-center justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="Navigation menu" className="flex items-center gap-1 rounded-control px-2 py-2 text-sm text-muted lg:hidden">
              Menu <ChevronDown aria-hidden className="size-3.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {links.map((link) => <DropdownMenuItem key={link.key} asChild>{link}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
          <NavPrice />
          <a href={X_URL} target="_blank" rel="noreferrer" aria-label="Mulligan on X" className={buttonVariants({ variant: "outline", size: "icon", className: "max-sm:hidden" })}>
            <XLogo aria-hidden className="size-4" />
          </a>
          <Link href={`/trade/${DEFAULT_MARKET}`} className={buttonVariants({ variant: "contrast", size: "md" })}>Open app</Link>
        </div>
      </div>
    </header>
  );
}
