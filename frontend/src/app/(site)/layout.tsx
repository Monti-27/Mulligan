import type { ReactNode } from "react";
import { FramePage } from "@/features/landing/components/frame";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { LandingNav } from "@/features/landing/components/landing-nav";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="landing min-h-dvh overflow-x-clip bg-bg">
      <LandingNav />
      <FramePage>
        {children}
        <LandingFooter />
      </FramePage>
    </div>
  );
}
