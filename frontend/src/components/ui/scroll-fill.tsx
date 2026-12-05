"use client";

import { motion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <motion.span style={{ opacity }} className="inline-block whitespace-pre">
      {children}
    </motion.span>
  );
}

/**
 * Text that starts dim and fills in word by word as it scrolls up the viewport. The scroll
 * position is run through a soft spring and each word takes a long, overlapping stretch of it, so
 * the fill trails the scroll and eases in instead of snapping. Screen readers get the plain sentence.
 */
export function ScrollFill({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.9", "start 0.28"] });
  const progress = useSpring(scrollYProgress, { stiffness: 42, damping: 20, mass: 0.9 });
  const words = text.split(" ");
  const span = 0.42;
  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((w, i) => {
          const start = (i / Math.max(1, words.length - 1)) * (1 - span);
          return (
            <Word key={`${w}-${i}`} progress={progress} range={[start, start + span]}>
              {i < words.length - 1 ? `${w} ` : w}
            </Word>
          );
        })}
      </span>
    </span>
  );
}
