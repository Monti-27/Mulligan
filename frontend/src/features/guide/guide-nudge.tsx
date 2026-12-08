"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { BookOpen } from "@/components/ui/icons";

const SEEN_KEY = "mulligan.guide-nudge.seen";
/** Let the terminal load and settle before pointing at anything. */
const APPEAR_MS = 1600;
/** The arrow is drawn in a 220 x 150 box and shown a little larger. */
const SCALE = 1.3;
const ARROW_W = 220 * SCALE;
const ARROW_H = 150 * SCALE;
/** Where the arrow's tip sits inside the shown box. */
const TIP = { x: 214 * SCALE, y: 123 * SCALE };
/** The highlighted button is shown larger than the real one, growing up from its bottom edge. */
const LIFT = 1.3;

function alreadySeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Storage is unavailable; the nudge simply will not be remembered.
  }
}

/**
 * First visit only: the page steps back behind a blur and a hand-drawn arrow points at the
 * trading guide. One click opens the guide; anything else dismisses it for good.
 */
export function GuideNudge({ anchor, onOpen }: { anchor: RefObject<HTMLElement | null>; onOpen: () => void }) {
  const [shown, setShown] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // "?tour" in the address always shows it, for demos and for checking it after a deploy.
    const forced = new URLSearchParams(window.location.search).has("tour");
    if (!forced && alreadySeen()) return;
    const t = setTimeout(() => {
      // Never interrupt something the visitor has already opened.
      if (document.querySelector('[role="dialog"][data-state="open"], dialog[open], [role="menu"][data-state="open"]')) return;
      setShown(true);
    }, APPEAR_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const measure = () => {
      const r = anchor.current?.getBoundingClientRect();
      // No room to point (button hidden, or too close to an edge): stay out of the way.
      setRect(r && r.width > 0 && r.left > ARROW_W + 24 && r.top > ARROW_H + 96 ? r : null);
    };
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [shown, anchor]);

  const dismiss = useCallback(() => {
    markSeen();
    setShown(false);
  }, []);

  useEffect(() => {
    if (!shown || !rect) return;
    button.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, rect, dismiss]);

  if (!shown || !rect) return null;
  const grown = (rect.width * (LIFT - 1)) / 2;
  const arrowLeft = rect.left - grown - 22 - TIP.x;
  const arrowTop = rect.bottom - (rect.height * LIFT) / 2 - TIP.y;

  return createPortal(
    <div className="guide-nudge" role="dialog" aria-modal="true" aria-label="New here? Take the trading guide">
      <button type="button" className="guide-nudge-scrim" aria-label="Dismiss" onClick={dismiss} />
      <div className="guide-nudge-copy" style={{ left: arrowLeft - 150, top: arrowTop - 78 }}>
        <strong>First time here?</strong>
        <span>See how a mulligan works in under a minute.</span>
        <button type="button" onClick={dismiss}>
          Skip for now
        </button>
      </div>
      <svg className="guide-nudge-arrow" style={{ left: arrowLeft, top: arrowTop }} width={ARROW_W} height={ARROW_H} viewBox="0 0 220 150" aria-hidden>
        <path className="guide-nudge-line" pathLength={1} d="M8,30 C36,2 78,14 72,56 C66,98 98,120 124,102 C148,85 136,52 113,58 C88,65 96,112 138,121 C156,125 172,125 186,123" />
        <g className="guide-nudge-head">
          <path d="M183,105 L214,123 L182,141 C188,129 188,117 183,105 Z" />
          <path d="M189,111 L194,134 M195,113 L200,131 M201,117 L205,128" />
        </g>
      </svg>
      <button
        ref={button}
        type="button"
        className="guide-nudge-target"
        style={{ left: rect.left, top: rect.top, minWidth: rect.width, height: rect.height, transform: `scale(${LIFT})` }}
        onClick={() => {
          dismiss();
          onOpen();
        }}
      >
        <BookOpen size={14} aria-hidden />
        Trading guide
      </button>
    </div>,
    document.body,
  );
}
