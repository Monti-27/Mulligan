import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Reveal } from "@/components/ui/reveal";
import { ScrollFill } from "@/components/ui/scroll-fill";
import { SOURCES, type SourceId } from "../content/sources";
import { FrameRow } from "./frame";

/** Framed editorial section: hairline top rule, eyebrow, headline, intro. */
export function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className,
  center = false,
  split = false,
  pageTitle = false,
}: {
  center?: boolean;
  pageTitle?: boolean;
  /** Heading in a left column that stays in view, content in the right column. */
  split?: boolean;
  id?: string;
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Heading = pageTitle ? "h1" : "h2";
  const Header = pageTitle ? "div" : Reveal;
  const header = (
    <Header className={cn("flex max-w-3xl flex-col gap-5", center && "mx-auto items-center text-center")}>
      <span className="font-mono text-[11.5px] tracking-[0.1em] text-muted uppercase">{eyebrow}</span>
      <Heading className={cn("font-medium tracking-[-0.04em] text-text", split ? "text-[32px] md:text-[40px]" : "text-[36px] md:text-[48px]", "leading-[1.06]")}>
        {!pageTitle && typeof title === "string" ? <ScrollFill text={title} /> : title}
      </Heading>
      {intro ? <p className="max-w-2xl text-[16.5px] leading-relaxed text-[#a9aeaa]">{intro}</p> : null}
    </Header>
  );
  if (split) {
    return (
      <FrameRow>
        <section id={id} className={cn("grid scroll-mt-20 md:grid-cols-[0.8fr_1.2fr]", className)}>
          <div className="border-border px-6 py-14 md:border-r md:px-12 md:py-20">
            <div className="md:sticky md:top-28">{header}</div>
          </div>
          <div className="min-w-0 border-t border-border md:border-t-0">{children}</div>
        </section>
      </FrameRow>
    );
  }
  return (
    <FrameRow>
      <section id={id} className={cn("scroll-mt-20 px-6 py-20 md:px-12 md:py-24", !children && "pb-12 md:pb-14", className)}>
        {header}
        {children ? <div className="mt-14">{children}</div> : null}
      </section>
    </FrameRow>
  );
}

/** Superscript link to a dated source in the sources list. */
export function Cite({ id }: { id: SourceId }) {
  const source = SOURCES[id];
  const n = Object.keys(SOURCES).indexOf(id) + 1;
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      title={`${source.title}. ${source.publisher}, ${source.date}`}
      className="ml-0.5 align-super font-mono text-[10px] text-faint no-underline hover:text-accent"
    >
      [{n}]
    </a>
  );
}
