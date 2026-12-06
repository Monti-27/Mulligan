import { Bento, Primer, TwoSides } from "@/features/landing/components/bento";
import { LiveTerms } from "@/features/landing/components/live-terms";
import { Cite, Section } from "@/features/landing/components/section";
import { Faq, Limits, PayoffCompare, PricingViz, ProblemViz, Rules, Timeline } from "@/features/landing/components/story";
import { TwoEndings } from "@/features/landing/components/two-endings";
import { Workflow } from "@/features/landing/components/workflow";
import { deployment } from "@/lib/data/paper/deployment";

const markup = (deployment.config.mulliganMarkupBps / 10_000).toFixed(1);

export function PrimerSection() {
  return (
    <>
      <Section id="primer" eyebrow="In one minute" title="A perp you already know, with one new right." intro="Three ideas are enough to understand the whole product." />
      <Primer />
    </>
  );
}

export function FeaturesSection() {
  return (
    <>
      <Section
        id="features"
        eyebrow="What you get"
        title="Everything a perp has, plus a way back."
        intro="The mulligan is not a slogan. It is a set of rules the program enforces, each one small enough to explain in a sentence."
      />
      <Bento />
    </>
  );
}

export function ProblemSection({ pageTitle = false }: { pageTitle?: boolean }) {
  return (
    <>
      <Section
        pageTitle={pageTitle}
        id="problem"
        eyebrow="The problem"
        title="A perp keeps every mistake."
        intro={
          <>
            Leverage turns a wrong first few minutes into a realized loss, and a fast market turns it into a liquidation. On October 10, 2025 that
            happened to more traders in one day than ever before
            <Cite id="oct10Decrypt" />.
          </>
        }
      />
      <ProblemViz />
    </>
  );
}

export function OutcomesSection() {
  return (
    <>
      <Section
        id="endings"
        eyebrow="Ten bad minutes"
        title="Same trade, two endings."
        intro="A long that goes wrong right after the fill. One trader holds a plain perp. The other added a 10-minute mulligan. Same price, same exit, one line that forks."
      />
      <TwoEndings />
    </>
  );
}

export function WorkflowSection({ pageTitle = false }: { pageTitle?: boolean }) {
  return (
    <>
      <Section
        pageTitle={pageTitle}
        id="how"
        eyebrow="How it works"
        title="One trade, start to finish."
        intro="Four steps, and the last one is optional. Follow the same $200 long through each of them."
      />
      <Workflow />
      <Rules />
    </>
  );
}

export function TermsSection() {
  return (
    <>
      <Section
        center
        id="terms"
        eyebrow="Live terms"
        title="The mulligan price, printed before you trade."
        intro="Every number below is quoted from the live SOL price and today's measured volatility, with the same math the program runs on chain."
      >
        <LiveTerms />
      </Section>
    </>
  );
}

export function PricingSection({ pageTitle = false }: { pageTitle?: boolean }) {
  return (
    <>
      <Section
        pageTitle={pageTitle}
        id="pricing"
        eyebrow="Pricing"
        title="Priced above the hindsight ceiling."
        intro={`The pool sells each mulligan at ${markup}× its fair price. In three months of real minute data, that beats what a trader could have taken out even by taking a mulligan at the exact worst price.`}
      />
      <PricingViz />
    </>
  );
}

export function SidesSection() {
  return (
    <>
      <Section id="sides" eyebrow="Both sides" title="One product, two seats." intro="Traders buy certainty about their first minutes. Liquidity providers get paid to sell it." />
      <TwoSides />
    </>
  );
}

export function CompareSection() {
  return (
    <>
      <Section id="compare" eyebrow="Compared" title="Four ways to handle a bad entry." intro="Each one as a payoff shape: profit and loss against where the price goes next." />
      <PayoffCompare />
    </>
  );
}

export function PriorSection() {
  return (
    <>
      <Section id="prior" eyebrow="Not a new idea" title="Forex traders have bought this since 2016." />
      <Timeline />
    </>
  );
}

export function LimitsSection() {
  return (
    <>
      <Section id="not" eyebrow="Limits" title="What this is not." intro="The honest edges, stated before you find them." />
      <Limits />
    </>
  );
}

export function QuestionsSection({ pageTitle = false }: { pageTitle?: boolean }) {
  return (
    <>
      <Section pageTitle={pageTitle} split id="faq" eyebrow="Questions" title="The objections, answered." intro="The six things people ask first.">
        <Faq />
      </Section>
    </>
  );
}
