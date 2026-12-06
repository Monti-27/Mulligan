"use client";

import { motion, useMotionTemplate, useScroll, useSpring, useTransform } from "motion/react";
import { useRef } from "react";
import { XLogo } from "@/components/ui/icons";
import { X_URL } from "@/lib/brand";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/brand/logo";
import { LOGO } from "@/components/brand/logo-paths";
import { DEFAULT_MARKET } from "@/lib/markets/registry";
import { FrameRow } from "./frame";

/**
 * One tile of hatching at a shallow 27 degrees. It is deliberately not 45: the arm of the k runs
 * at 45, and hatch lines parallel to a letter's edge read as a doubled outline.
 */
const HATCH_TILE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='8'><path d='M0,8L16,0M-2,1L2,-1M14,9L18,7' stroke='white' stroke-opacity='0.42' stroke-width='1.1'/></svg>",
  );

/**
 * Closing call to action, set as one very large line. "take it back." starts as hatched outlines,
 * the way the site marks a stretch that gets voided, and fills solid from the left as you scroll.
 */
export function Closing() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "start 0.12"] });
  const progress = useSpring(scrollYProgress, { stiffness: 46, damping: 20, mass: 0.9 });
  const hidden = useTransform(progress, [0, 1], [100, 0]);
  const clipPath = useMotionTemplate`inset(-10% ${hidden}% -10% 0)`;
  // Sized off the section itself so the line always runs the full width between the paddings.
  const big = "block text-[calc((100cqw-3rem)/4.94)] leading-[0.92] font-semibold tracking-[-0.045em] whitespace-nowrap md:text-[calc((100cqw-6rem)/4.94)]";
  return (
    <FrameRow>
      <section ref={ref} className="overflow-hidden [container-type:inline-size]">
        <div className="px-6 pt-20 pb-16 md:px-12 md:pt-28 md:pb-24">
          <p className="text-[22px] leading-none font-medium tracking-[-0.03em] text-muted md:text-[34px]">Trade like you can</p>
          <h2 className="relative mt-3 -ml-[0.04em] md:mt-5">
            <span className="sr-only">Trade like you can take it back.</span>
            {/* Hatch and outline both come from the line's flattened silhouette in one filter.
                Text strokes and background-clip trace every overlapping contour inside letters
                like k; the silhouette has none. */}
            <svg aria-hidden width="0" height="0" className="absolute">
              <filter id="cta-hatch" x="-2%" y="-10%" width="104%" height="120%" colorInterpolationFilters="sRGB">
                <feImage href={HATCH_TILE} x="0" y="0" width="16" height="8" result="tile" />
                <feTile in="tile" result="hatch" />
                {/* Overlapping contours leave hairline seams in the alpha; close them before using it. */}
                <feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="fat" />
                <feMorphology in="fat" operator="erode" radius="1.6" result="solid" />
                <feComposite in="hatch" in2="solid" operator="in" result="fill" />
                <feMorphology in="solid" operator="dilate" radius="1" result="grown" />
                <feComposite in="grown" in2="solid" operator="out" result="ring" />
                <feFlood floodColor="#ffffff" floodOpacity="0.55" />
                <feComposite in2="ring" operator="in" result="rim" />
                <feMerge>
                  <feMergeNode in="fill" />
                  <feMergeNode in="rim" />
                </feMerge>
              </filter>
            </svg>
            <span aria-hidden className={`${big} text-white`} style={{ filter: "url(#cta-hatch)" }}>
              take it back.
            </span>
            <motion.span aria-hidden style={{ clipPath }} className={`${big} absolute inset-0 text-text`}>
              take it back.
            </motion.span>
          </h2>
          <div className="mt-12 flex flex-wrap items-end justify-between gap-x-10 gap-y-8 md:mt-16">
            <p className="max-w-[420px] text-[16.5px] leading-relaxed text-muted">Paper trading on live SOL prices. No wallet needed.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/trade/${DEFAULT_MARKET}`} className={buttonVariants({ variant: "contrast", size: "lg" })}>
                Start paper trading
              </Link>
              <Link href="/how-it-works" className={buttonVariants({ variant: "outline", size: "lg" })}>
                How it works
              </Link>
            </div>
          </div>
        </div>
      </section>
    </FrameRow>
  );
}

const FOOTER: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: "Product", links: [["Trade SOL-PERP", `/trade/${DEFAULT_MARKET}`], ["Liquidity pool", "/pool"], ["Leaderboard", "/leaderboard"], ["X / Twitter", X_URL]] },
  { title: "Learn", links: [["What Mulligan is", "/how-it-works#primer"], ["How it works", "/how-it-works"], ["Pricing", "/pricing"], ["FAQ", "/faq"]] },
  { title: "Honest bits", links: [["What this is not", "/how-it-works#not"], ["Both sides", "/how-it-works#sides"]] },
];

/** Link columns over a giant wordmark that fades into the bottom edge. */
export function LandingFooter() {
  return (
    <FrameRow>
      <footer>
        <div className="grid gap-10 px-6 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)] md:px-12">
          <div className="flex flex-col gap-4">
            <Wordmark size={16} />
            <p className="max-w-[280px] text-[14px] leading-relaxed text-[#b0b5b1]">
              A SOL perpetual on Solana where a losing trade can be taken back for 10 minutes or 1 hour.
            </p>
            <span className="font-mono text-[11px] tracking-[0.1em] text-faint uppercase">Devnet and paper trading only</span>
            <a
              href={X_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-fit items-center gap-2 text-[14px] text-text/90 transition-colors hover:text-white"
            >
              <XLogo aria-hidden className="size-4" /> @mulliganperps
            </a>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col gap-3">
              <span className="text-[12.5px] text-faint">{col.title}</span>
              {col.links.map(([label, href]) =>
                href.startsWith("http") ? (
                  <a key={label} href={href} target="_blank" rel="noreferrer" className="w-fit text-[14.5px] text-text/90 hover:text-white">
                    {label}
                  </a>
                ) : (
                  <Link key={label} href={href} className="w-fit text-[14.5px] text-text/90 hover:text-white">
                    {label}
                  </Link>
                ),
              )}
            </nav>
          ))}
        </div>
        <div aria-hidden className="pointer-events-none border-t border-border px-6 pt-6 select-none md:px-12">
          <svg viewBox={`${LOGO.lettersX + 14.2} 0 ${LOGO.width - LOGO.lettersX - 14.2} ${LOGO.capHeight + LOGO.descender}`} className="h-auto w-full">
            <defs>
              <linearGradient id="wm" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={LOGO.capHeight + LOGO.descender}>
                <stop offset="0" stopColor="white" stopOpacity="0.3" />
                <stop offset="1" stopColor="white" stopOpacity="0.03" />
              </linearGradient>
              <clipPath id="wm-slab">
                <path d={LOGO.slabFirst} />
              </clipPath>
            </defs>
            <path d={LOGO.letters} transform={`translate(${LOGO.lettersX} 0)`} fill="url(#wm)" />
            <g clipPath="url(#wm-slab)" fill="none" stroke="url(#wm)">
              <path d={LOGO.slabHatch} strokeWidth="5" />
              <path d={LOGO.slabFirst} strokeWidth="6" />
            </g>
            <path d={LOGO.slabSecond} fill="url(#wm)" />
          </svg>
        </div>
      </footer>
    </FrameRow>
  );
}
