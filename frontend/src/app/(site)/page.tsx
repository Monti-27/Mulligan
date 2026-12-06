import type { Metadata } from "next";
import { HeroBlock } from "@/features/landing/components/hero";
import { Closing } from "@/features/landing/components/landing-footer";
import { LegacyLandingLinks } from "@/features/landing/components/legacy-landing-links";
import { PrimerSection, FeaturesSection, ProblemSection, OutcomesSection, WorkflowSection, TermsSection, PricingSection, SidesSection, CompareSection, PriorSection, LimitsSection, QuestionsSection } from "@/features/landing/components/product-sections";

export const metadata: Metadata = {
  title: { absolute: "Mulligan · The perp with a do-over" },
};

export default function LandingPage() {
  return (
    <>
      <LegacyLandingLinks />
      <HeroBlock />
      <PrimerSection />
      <FeaturesSection />
      <ProblemSection />
      <OutcomesSection />
      <WorkflowSection />
      <TermsSection />
      <PricingSection />
      <SidesSection />
      <CompareSection />
      <PriorSection />
      <LimitsSection />
      <QuestionsSection />
      <Closing />
    </>
  );
}
