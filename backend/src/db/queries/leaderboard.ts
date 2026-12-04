import { desc, inArray, sql } from 'drizzle-orm';
import type { LeaderboardEntry } from '@mulligan/schemas';
import type { Database } from '../db.tokens.js';
import { positions } from '../schema.js';

/** Statuses of positions that were actually opened (rejected and cancelled requests never traded). */
const TRADED = ['open', 'pending_close', 'pending_mulligan', 'closed', 'mulliganed', 'liquidated'] as const;

/**
 * "Most money saved": refunds summed by owner. Reads `positions` rather than `events` so that
 * liquidations that auto-mulliganed inside the window count too (their feed amount is pnl, not refund).
 */
export async function leaderboard(db: Database, limit: number): Promise<LeaderboardEntry[]> {
  const totalRefunded = sql<string>`coalesce(sum(${positions.refund}), 0)`;
  const mulligans = sql<number>`count(*) filter (where ${positions.status} = 'mulliganed' or ${positions.refund} > 0)`;
  const rows = await db
    .select({
      owner: positions.owner,
      totalRefunded: totalRefunded.mapWith(String),
      mulligans: mulligans.mapWith(Number),
      trades: sql<number>`count(*)`.mapWith(Number),
    })
    .from(positions)
    .where(inArray(positions.status, [...TRADED]))
    .groupBy(positions.owner)
    .having(sql`${mulligans} > 0`)
    .orderBy(desc(totalRefunded), desc(mulligans))
    .limit(limit);
  return rows.map((r) => ({
    owner: r.owner,
    totalRefunded: trimNumeric(r.totalRefunded),
    mulligans: r.mulligans,
    trades: r.trades,
  }));
}

/** Postgres may render a numeric sum as "123" or "123.0"; base units are integers. */
function trimNumeric(v: string): string {
  const dot = v.indexOf('.');
  return dot === -1 ? v : v.slice(0, dot);
}
