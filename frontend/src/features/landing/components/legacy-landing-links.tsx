"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { siteNavigation } from "../content/navigation";

export function LegacyLandingLinks() {
  const router = useRouter();
  useEffect(() => {
    const follow = () => {
      if (window.location.pathname !== "/") return;
      const page = siteNavigation.find(({ legacyHash }) => legacyHash === window.location.hash);
      if (page) router.replace(page.href);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [router]);
  return null;
}
