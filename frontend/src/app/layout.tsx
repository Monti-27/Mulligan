import type { Metadata, Viewport } from "next";
import { DevnetAnnouncement } from "@/components/shell/devnet-announcement";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProviders } from "@/providers/app-providers";
import { fontMono, fontSans } from "./fonts";
import "./globals.css";

const siteUrl = process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Mulligan · The perp with a do-over", template: "%s · Mulligan" },
  description:
    "Trade SOL perpetuals on Solana. Add a 10-minute or 1-hour mulligan to any trade, and if it goes wrong, take a mulligan and the loss comes back, up to your collateral.",
};

export const viewport: Viewport = {
  themeColor: "#07080a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fontSans.variable} ${fontMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        {process.env.NEXT_PUBLIC_DATA_MODE === "live" && <DevnetAnnouncement />}
        <AppProviders>
          <TooltipProvider delayDuration={200}>
            {children}
            <Toaster />
          </TooltipProvider>
        </AppProviders>
      </body>
    </html>
  );
}
