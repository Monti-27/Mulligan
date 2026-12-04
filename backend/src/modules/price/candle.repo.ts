import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { Candle } from '@mulligan/schemas';
import { DB, type Database } from '../../db/db.tokens.js';
import { priceCandles } from '../../db/schema.js';
import type { MinuteClose } from './sigma.js';

@Injectable()
export class CandleRepo {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * Upserts a 1-minute candle. A minute written twice (restart mid-minute, late flush) merges:
   * the first open stays, highs and lows widen, the latest close wins.
   */
  async upsert(symbol: string, candle: Candle): Promise<void> {
    await this.db
      .insert(priceCandles)
      .values({ symbol, minute: candle.time, ...pickOhlc(candle) })
      .onConflictDoUpdate({
        target: [priceCandles.symbol, priceCandles.minute],
        set: {
          high: sql`greatest(${priceCandles.high}, excluded.high)`,
          low: sql`least(${priceCandles.low}, excluded.low)`,
          close: sql`excluded.close`,
        },
      });
  }

  /** The latest `limit` minutes in [fromS, toS], returned oldest first. */
  async minutes(symbol: string, fromS: number, toS: number, limit: number): Promise<Candle[]> {
    const rows = await this.db
      .select()
      .from(priceCandles)
      .where(
        and(eq(priceCandles.symbol, symbol), gte(priceCandles.minute, fromS), lte(priceCandles.minute, toS)),
      )
      .orderBy(desc(priceCandles.minute))
      .limit(limit);
    return rows.reverse().map((r) => ({ time: r.minute, ...pickOhlc(r) }));
  }

  async closesSince(symbol: string, fromMinute: number): Promise<MinuteClose[]> {
    return this.db
      .select({ minute: priceCandles.minute, close: priceCandles.close })
      .from(priceCandles)
      .where(and(eq(priceCandles.symbol, symbol), gte(priceCandles.minute, fromMinute)))
      .orderBy(asc(priceCandles.minute));
  }
}

function pickOhlc(c: { open: number; high: number; low: number; close: number }) {
  return { open: c.open, high: c.high, low: c.low, close: c.close };
}
