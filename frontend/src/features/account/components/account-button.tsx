"use client";

import { Check, ChevronDown, Copy, LogOut } from "@/components/ui/icons";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { isLiveMode } from "@/lib/env";
import { shortAddress } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";

/** Deterministic two-tone avatar from an address, so an account is recognisable at a glance. */
export function AccountAvatar({ address, size = 20, className }: { address: string; size?: number; className?: string }) {
  let h = 0;
  for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) >>> 0;
  const a = h % 360;
  const b = (a + 70) % 360;
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)]", className)}
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${a} 70% 62%), hsl(${b} 65% 42%))` }}
    />
  );
}

export function AccountButton() {
  const { ready, authenticated, wallet, walletKind, login, logout } = useSession();
  const [copied, setCopied] = useState(false);

  if (!ready) return <Skeleton className="h-9 w-32 rounded-control" />;
  if (!authenticated || !wallet) {
    return (
      <Button variant="primary" size="md" className="h-9" onClick={login} data-testid="sign-in">
        {isLiveMode ? "Sign in" : "Start paper trading"}
      </Button>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(wallet);
    setCopied(true);
    toast.success("Address copied");
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex h-9 items-center gap-2 rounded-control pr-2 pl-1.5 text-left hairline hover:bg-white/[0.04]" aria-label="Account menu" data-testid="wallet-menu">
          <AccountAvatar address={wallet} size={22} />
          <span className="num font-mono text-[12px] text-text max-sm:hidden">{shortAddress(wallet)}</span>
          <ChevronDown aria-hidden className="size-3.5 text-faint" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{isLiveMode ? (walletKind === "external" ? "External wallet" : "Embedded wallet") : "Paper account (this browser)"}</DropdownMenuLabel>
        <div className="flex items-center gap-2.5 px-2.5 pb-2">
          <AccountAvatar address={wallet} size={28} />
          <span className="num font-mono text-[12px] text-muted">{shortAddress(wallet, 6)}</span>
        </div>
        <DropdownMenuSeparator />
        {isLiveMode ? (
          <DropdownMenuItem onSelect={() => void copy()}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            Copy address
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => void logout()}>
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
