import { BookOpen, ChartCandlestick, Help, Layers, Percent, Trophy, type AppIcon } from "@/components/ui/icons";
import { DEFAULT_MARKET } from "@/lib/markets/registry";

export interface NavItem {
  href: string;
  /** Path prefix that marks the item active; null for links that are never "current". */
  match: string | null;
  label: string;
  icon: AppIcon;
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

export const APP_NAV: readonly NavItem[] = [
  { href: `/trade/${DEFAULT_MARKET}`, match: "/trade", label: "Trade", icon: ChartCandlestick },
  { href: "/pool", match: "/pool", label: "Pool", icon: Layers },
  { href: "/leaderboard", match: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

export const NAV_GROUPS: readonly NavGroup[] = [
  { label: "Overview", items: [APP_NAV[0]!] },
  { label: "Account", items: [APP_NAV[1]!, APP_NAV[2]!] },
  {
    label: "Learn",
    items: [
      { href: "/how-it-works", match: null, label: "How it works", icon: BookOpen },
      { href: "/pricing", match: null, label: "Pricing", icon: Percent },
    ],
  },
  { label: "Others", items: [{ href: "/faq", match: null, label: "Support", icon: Help }] },
];

export function isActive(item: NavItem, pathname: string | null): boolean {
  return item.match !== null && (pathname?.startsWith(item.match) ?? false);
}
