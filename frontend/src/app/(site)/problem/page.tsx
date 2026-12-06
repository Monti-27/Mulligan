import type { Metadata } from "next";
import { ProblemSection, OutcomesSection } from "@/features/landing/components/product-sections";

export const metadata: Metadata = {
  title: "The problem",
  description: "See how a leveraged SOL trade responds to a sudden move and how a timed mulligan changes the outcome.",
};

export default function TheProblemPage() {
  return (
    <>
      <ProblemSection pageTitle />
      <OutcomesSection />
    </>
  );
}
