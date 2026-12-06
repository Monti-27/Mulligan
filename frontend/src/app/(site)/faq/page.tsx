import type { Metadata } from "next";
import { QuestionsSection } from "@/features/landing/components/product-sections";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers to questions about Mulligan protection, costs, liquidation and settlement.",
};

export default function FaqPage() {
  return <QuestionsSection pageTitle />;
}
