import type { Metadata } from "next";
import { WorkflowSection, PrimerSection, SidesSection, LimitsSection } from "@/features/landing/components/product-sections";

export const metadata: Metadata = {
  title: "How it works",
  description: "Follow a protected SOL perpetual from the first quote through settlement. Explore the rules, the LP pool and the refund cap.",
};

export default function HowItWorksPage() {
  return (
    <>
      <WorkflowSection pageTitle />
      <PrimerSection />
      <SidesSection />
      <LimitsSection />
    </>
  );
}
