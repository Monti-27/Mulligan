"use client";

import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/components/ui/use-now";
import { useFeed } from "@/features/feed/hooks/use-feed";
import { FeedLine } from "./feed-line";

/** Live activity strip. New events slide in from the left; no endless marquee. */
export function ActivityTicker({ className, limit = 14 }: { className?: string; limit?: number }) {
  const { data } = useFeed();
  const now = useNow();
  return (
    <div
      className={cn("flex h-8 shrink-0 items-center gap-3 overflow-hidden rounded-control bg-surface px-3 text-[12px] text-muted hairline", className)}
      aria-label="Live activity"
    >
      <span className="flex shrink-0 items-center gap-1.5 text-text">
        <span aria-hidden className="size-1.5 rounded-full bg-mulligan" />
        Live
      </span>
      <span aria-hidden className="h-3.5 w-px shrink-0 bg-border" />
      <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
        <ul className="flex items-center gap-6 whitespace-nowrap">
          {data ? (
            <AnimatePresence initial={false}>
              {data.slice(0, limit).map((e) => (
                <motion.li key={e.id} layout="position" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
                  <FeedLine event={e} now={now} />
                </motion.li>
              ))}
            </AnimatePresence>
          ) : (
            [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-3 w-40" />)
          )}
        </ul>
      </div>
    </div>
  );
}
