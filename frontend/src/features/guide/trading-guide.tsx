"use client";

import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { BookOpen, X } from "@/components/ui/icons";
import { TokenIcon } from "@/components/ui/token-icon";
import { ASSETS } from "@/lib/markets/registry";
import { GuideNudge } from "./guide-nudge";
import { DirectionScene, LeverageScene, LiquidationScene, MulliganScene, PriceScene } from "./guide-scenes";
import "./trading-guide.css";

interface Chapter {
  title: string;
  body: string;
  Scene: ComponentType;
  /** How long the chapter plays before moving on by itself. */
  seconds: number;
}

const CHAPTERS: Chapter[] = [
  {
    title: "Trade price movement",
    body: "Use USDC as collateral to take a position on SOL's price, without having to buy SOL itself.",
    Scene: PriceScene,
    seconds: 7,
  },
  {
    title: "Choose a direction",
    body: "Go long if you think the price will rise, or short if you think it will fall.",
    Scene: DirectionScene,
    seconds: 8,
  },
  {
    title: "Size up with leverage",
    body: "Leverage opens a bigger position with the same collateral, so gains and losses both move faster.",
    Scene: LeverageScene,
    seconds: 9,
  },
  {
    title: "Take a mulligan",
    body: "Add a 10-minute or 1-hour window when you open. If the trade goes wrong inside it, take it back and the loss is refunded, up to your collateral.",
    Scene: MulliganScene,
    seconds: 10,
  },
  {
    title: "Watch liquidation",
    body: "More leverage leaves less room before liquidation. If it happens inside your mulligan window, the loss is still refunded.",
    Scene: LiquidationScene,
    seconds: 10,
  },
];

function Player({ onFinish }: { onFinish: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const chapter = CHAPTERS[step]!;
  const last = step === CHAPTERS.length - 1;
  const playing = !paused && !hidden;
  const { Scene } = chapter;
  return (
    <Dialog.Content
      ref={root}
      className="guide"
      tabIndex={-1}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        root.current?.focus({ preventScroll: true });
      }}
    >
      <div className="guide-top">
        <button type="button" aria-label={paused ? "Resume autoplay" : "Pause autoplay"} onClick={() => setPaused(!paused)}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
            {paused ? <path d="M4 2.5 13 8l-9 5.5z" /> : <path d="M4 2.5h2.6v11H4zm5.4 0H12v11H9.4z" />}
          </svg>
        </button>
        <Dialog.Close aria-label="Close trading guide">
          <X size={18} />
        </Dialog.Close>
      </div>
      <nav className="guide-progress" aria-label="Guide chapters">
        {CHAPTERS.map((c, i) => (
          <button
            type="button"
            key={c.title}
            aria-label={`Chapter ${i + 1}: ${c.title}`}
            aria-current={i === step ? "step" : undefined}
            data-done={i < step}
            onClick={() => setStep(i)}
          >
            <i>
              {i === step ? (
                <span
                  key={step}
                  className="guide-progress-fill"
                  style={{ animationDuration: `${c.seconds}s`, animationPlayState: playing ? "running" : "paused" }}
                  onAnimationEnd={() => (last ? undefined : setStep(step + 1))}
                />
              ) : null}
            </i>
          </button>
        ))}
      </nav>
      <div className="guide-scene" key={step}>
        <div className="guide-asset">
          <TokenIcon asset={ASSETS.SOL} size={22} />
          <strong>SOL</strong>
          <small>Example</small>
        </div>
        <div className="guide-stage-wrap">
          <Scene />
        </div>
      </div>
      <div className="guide-copy" aria-live="polite" key={`copy-${step}`}>
        <Dialog.Title>{chapter.title}</Dialog.Title>
        <Dialog.Description>{chapter.body}</Dialog.Description>
      </div>
      <div className="guide-actions">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        {last ? (
          <button type="button" className="guide-primary" onClick={onFinish}>
            Start trading
          </button>
        ) : (
          <button type="button" className="guide-primary" onClick={() => setStep(step + 1)}>
            Next
          </button>
        )}
      </div>
    </Dialog.Content>
  );
}

/** "Trading guide": a short animated walkthrough of how a Mulligan trade works. */
export function TradingGuide({ className, nudge = false }: { className?: string; /** Point first-time visitors at this button. */ nudge?: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {nudge && !open ? <GuideNudge anchor={trigger} onOpen={() => setOpen(true)} /> : null}
      <Dialog.Trigger ref={trigger} className={className}>
        <BookOpen size={14} aria-hidden />
        Trading guide
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="guide-backdrop" />
        <Player onFinish={() => setOpen(false)} />
      </Dialog.Portal>
    </Dialog.Root>
  );
}
