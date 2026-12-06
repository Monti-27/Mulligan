import type { FeedEvent } from "@mulligan/schemas";
import { formatAgo, minus } from "@/components/display";
import { formatUsd, shortAddress } from "@/lib/format";

/** "8f3a…k2 mulliganed −$42.10 · 3s ago" */
export function FeedLine({ event, now }: { event: FeedEvent; now: number }) {
  const amount = BigInt(event.amount);
  const who = <span className="num text-muted">{shortAddress(event.owner, 4)}</span>;
  const ago = now > 0 ? <span className="text-muted"> · {formatAgo(now - event.createdAt)}</span> : null;
  switch (event.kind) {
    case "mulliganed":
      return (
        <span>
          {who} took back <span className="num text-mulligan">{minus(formatUsd(-amount))}</span>
          {ago}
        </span>
      );
    case "opened":
      return (
        <span>
          {who} opened {event.side} <span className="num text-text">{formatUsd(amount, { compact: true })}</span>
          {ago}
        </span>
      );
    case "closed":
      return (
        <span>
          {who} closed {event.side} <span className={amount >= 0n ? "num text-up" : "num text-down"}>{minus(formatUsd(amount, { signed: true }))}</span>
          {ago}
        </span>
      );
    case "liquidated":
      return (
        <span>
          {who} was liquidated <span className="num text-down">{minus(formatUsd(amount, { signed: true }))}</span>
          {ago}
        </span>
      );
  }
}
