import type { FeedEvent, FeedEventKind, Position, PositionStatus } from '@mulligan/schemas';

/** Statuses a position can only reach after execute_open filled it. */
const OPENED: ReadonlySet<PositionStatus> = new Set([
  'open',
  'pending_close',
  'pending_mulligan',
  'closed',
  'mulliganed',
  'liquidated',
]);

const TERMINAL: Partial<Record<PositionStatus, FeedEventKind>> = {
  closed: 'closed',
  mulliganed: 'mulliganed',
  liquidated: 'liquidated',
};

export interface TxContext {
  signature: string | null;
  /** Fallback timestamp (unix seconds) when the position carries none. */
  nowS: number;
}

export function feedEventId(position: string, kind: FeedEventKind): string {
  return `${position}:${kind}`;
}

/**
 * Feed events implied by a status transition versus the stored row (`prev` null when the
 * position was never indexed). A transition seen late still yields every missed event once;
 * ids are `${position}:${kind}`, so replays dedupe in the database.
 */
export function deriveFeedEvents(prev: PositionStatus | null, next: Position, ctx: TxContext): FeedEvent[] {
  const events: FeedEvent[] = [];
  const terminal = TERMINAL[next.status];
  const wasOpened = prev !== null && OPENED.has(prev);
  if (OPENED.has(next.status) && !wasOpened) {
    // When open and close are both first seen now, this tx is the close, not the open.
    const signature = terminal ? null : ctx.signature;
    events.push(event(next, 'opened', next.sizeUsd, signature, next.openedAt ?? ctx.nowS));
  }
  if (terminal && prev !== next.status) {
    const amount = terminal === 'mulliganed' ? next.refund : next.pnl;
    events.push(event(next, terminal, amount, ctx.signature, next.closedAt ?? ctx.nowS));
  }
  return events;
}

function event(
  p: Position,
  kind: FeedEventKind,
  amount: string,
  txSignature: string | null,
  createdAt: number,
): FeedEvent {
  return {
    id: feedEventId(p.address, kind),
    kind,
    owner: p.owner,
    position: p.address,
    symbol: p.symbol,
    side: p.side,
    amount,
    txSignature,
    createdAt,
  };
}
