import {
  bigint,
  doublePrecision,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { FeedEventKind, PositionStatus, Side } from '@mulligan/schemas';

/**
 * Owner: A3. Read models fed by the indexer and the price service. Amounts are base-unit strings.
 * Type-only imports from @mulligan/schemas: drizzle-kit loads this file through CJS. schema.spec.ts
 * checks the enum tuples below against the Zod enums.
 */

export const SIDES = ['long', 'short'] as const satisfies readonly Side[];
export const POSITION_STATUSES = [
  'pending_open',
  'open',
  'pending_close',
  'pending_mulligan',
  'closed',
  'mulliganed',
  'liquidated',
  'rejected',
  'cancelled',
] as const satisfies readonly PositionStatus[];
export const FEED_EVENT_KINDS = [
  'opened',
  'closed',
  'mulliganed',
  'liquidated',
] as const satisfies readonly FeedEventKind[];

export const sideEnum = pgEnum('side', SIDES);
export const positionStatusEnum = pgEnum('position_status', POSITION_STATUSES);
export const feedEventKindEnum = pgEnum('feed_event_kind', FEED_EVENT_KINDS);

/** u64 base units (20 digits) and i64 signed amounts (sign + 19 digits) without precision loss. */
const u64 = (name: string) => numeric(name, { precision: 20, scale: 0 });
const i64 = u64;
const unixSeconds = (name: string) => bigint(name, { mode: 'number' });

export const positions = pgTable(
  'positions',
  {
    pubkey: text('pubkey').primaryKey(),
    owner: text('owner').notNull(),
    market: text('market').notNull(),
    symbol: text('symbol').notNull(),
    side: sideEnum('side').notNull(),
    status: positionStatusEnum('status').notNull(),
    collateral: u64('collateral').notNull(),
    sizeUsd: u64('size_usd').notNull(),
    leverageX10: integer('leverage_x10').notNull(),
    entryPrice: u64('entry_price'),
    exitPrice: u64('exit_price'),
    pnl: i64('pnl').notNull(),
    refund: u64('refund').notNull(),
    mulliganWindowS: integer('mulligan_window_s'),
    mulliganUntil: unixSeconds('mulligan_until'),
    mulliganPremium: u64('mulligan_premium').notNull(),
    openedAt: unixSeconds('opened_at'),
    closedAt: unixSeconds('closed_at'),
    slot: unixSeconds('slot'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('positions_owner_idx').on(t.owner), index('positions_status_idx').on(t.status)],
);

export const events = pgTable(
  'events',
  {
    /** `${position}:${kind}`: each kind happens at most once per position, so replays dedupe. */
    id: text('id').primaryKey(),
    kind: feedEventKindEnum('kind').notNull(),
    position: text('position').notNull(),
    owner: text('owner').notNull(),
    symbol: text('symbol').notNull(),
    side: sideEnum('side').notNull(),
    /** opened: size; closed: pnl; mulliganed: refund; liquidated: pnl. */
    amount: i64('amount').notNull(),
    txSig: text('tx_sig'),
    slot: unixSeconds('slot'),
    createdAt: unixSeconds('created_at').notNull(),
  },
  (t) => [
    index('events_created_at_idx').on(t.createdAt.desc()),
    index('events_owner_idx').on(t.owner),
  ],
);

export const priceCandles = pgTable(
  'price_candles',
  {
    symbol: text('symbol').notNull(),
    /** Unix seconds of the minute's start. */
    minute: unixSeconds('minute').notNull(),
    open: doublePrecision('open').notNull(),
    high: doublePrecision('high').notNull(),
    low: doublePrecision('low').notNull(),
    close: doublePrecision('close').notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.minute] })],
);

export const poolSnapshots = pgTable('pool_snapshots', {
  /** Unix seconds of the minute's start; the latest pool state in that minute wins. */
  ts: unixSeconds('ts').primaryKey(),
  assets: u64('assets').notNull(),
  reserved: u64('reserved').notNull(),
  premiums: u64('premiums').notNull(),
  refunds: u64('refunds').notNull(),
  utilizationBps: integer('utilization_bps').notNull(),
});

export const users = pgTable('users', {
  privyUserId: text('privy_user_id').primaryKey(),
  wallet: text('wallet').notNull().unique(),
  firstSeen: timestamp('first_seen', { withTimezone: true }).notNull().defaultNow(),
  faucetClaims: integer('faucet_claims').notNull().default(0),
});

export type PositionRow = typeof positions.$inferSelect;
export type NewPositionRow = typeof positions.$inferInsert;
export type EventRow = typeof events.$inferSelect;
export type NewEventRow = typeof events.$inferInsert;
export type CandleRow = typeof priceCandles.$inferSelect;
