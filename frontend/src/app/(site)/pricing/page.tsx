import type { Metadata } from "next";
import { PricingSection, TermsSection } from "@/features/landing/components/product-sections";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Explore protection premiums, volatility, fees and current quotes for SOL perpetuals.",
};

export default function PricingPage() {
  return (
    <>
      <PricingSection pageTitle />
      <TermsSection />
    </>
  );
}
