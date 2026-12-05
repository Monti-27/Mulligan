import { Inject, Injectable } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import type { FeedEvent, Pool, Position, PositionStatus } from '@mulligan/schemas';
import { DB, type Database } from '../../db/db.tokens.js';
import { events, poolSnapshots, positions, type EventRow, type NewPositionRow } from '../../db/schema.js';

/** Read-model writes for the indexer and reads for the feed. */
@Injectable()
export class PositionRepo {
  constructor(@Inject(DB) private readonly db: Database) {}

  async statusOf(address: string): Promise<PositionStatus | null> {
    const [row] = await this.db
      .select({ status: positions.status })
      .from(positions)
      .where(eq(positions.pubkey, address))
      .limit(1);
    return row?.status ?? null;
  }

  async upsert(position: Position, slot: number | null): Promise<void> {
    const row = toRow(position, slot);
    const { pubkey: _pubkey, ...changes } = row;
    await this.db
      .insert(positions)
      .values(row)
      .onConflictDoUpdate({ target: positions.pubkey, set: { ...changes, updatedAt: sql`now()` } });
  }

  /** Inserts new feed events; returns only the ones that were not stored before. */
  async insertEvents(feed: readonly FeedEvent[], slot: number | null): Promise<FeedEvent[]> {
    if (feed.length === 0) return [];
    const inserted = await this.db
      .insert(events)
      .values(
        feed.map((e) => ({
          id: e.id,
          kind: e.kind,
          position: e.position,
          owner: e.owner,
          symbol: e.symbol,
          side: e.side,
          amount: e.amount,
          txSig: e.txSignature,
          slot,
          createdAt: e.createdAt,
        })),
      )
      .onConflictDoNothing({ target: events.id })
      .returning();
    return inserted.map(toFeedEvent);
  }

  async recentEvents(limit: number): Promise<FeedEvent[]> {
    const rows = await this.db.select().from(events).orderBy(desc(events.createdAt), desc(events.id)).limit(limit);
    return rows.map(toFeedEvent);
  }

  /** One snapshot per minute; the latest pool state within the minute wins. */
  async snapshotPool(pool: Pool, minute: number): Promise<void> {
    const values = {
      assets: pool.totalAssets,
      reserved: pool.reserved,
      premiums: pool.premiumsEarned,
      refunds: pool.refundsPaid,
      utilizationBps: pool.utilizationBps,
    };
    await this.db
      .insert(poolSnapshots)
      .values({ ts: minute, ...values })
      .onConflictDoUpdate({ target: poolSnapshots.ts, set: values });
  }
}

function toRow(p: Position, slot: number | null): NewPositionRow {
  return {
    pubkey: p.address,
    owner: p.owner,
    market: p.market,
    symbol: p.symbol,
    side: p.side,
    status: p.status,
    collateral: p.collateral,
    sizeUsd: p.sizeUsd,
    leverageX10: p.leverageX10,
    entryPrice: p.entryPriceE8,
    exitPrice: p.exitPriceE8,
    pnl: p.pnl,
    refund: p.refund,
    mulliganWindowS: p.mulliganWindowSeconds,
    mulliganUntil: p.mulliganUntil,
    mulliganPremium: p.mulliganPremium,
    openedAt: p.openedAt,
    closedAt: p.closedAt,
    slot,
  };
}

function toFeedEvent(row: EventRow): FeedEvent {
  return {
    id: row.id,
    kind: row.kind,
    owner: row.owner,
    position: row.position,
    symbol: row.symbol,
    side: row.side,
    amount: row.amount,
    txSignature: row.txSig,
    createdAt: row.createdAt,
  };
}
