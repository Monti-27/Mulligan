import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import { ApiRoutes, type FeedResponse, type LeaderboardResponse } from '@mulligan/schemas';
import type { z } from 'zod';
import { desc, gte, sql } from 'drizzle-orm';
import { poolSnapshots } from '../../db/schema.js';
import { DB, type Database } from '../../db/db.tokens.js';
import { leaderboard } from '../../db/queries/leaderboard.js';
import { PositionRepo } from '../indexer/position.repo.js';

/** Rows on the leaderboard. ApiRoutes.leaderboard takes no query (see NOTES/backend-workers.md). */
export const LEADERBOARD_SIZE = 50;

/** Validation runs in the global StandardSchemaValidationPipe (A2, common/http-setup.ts). */
@Controller()
export class FeedController {
  constructor(
    private readonly positions: PositionRepo,
    @Inject(DB) private readonly db: Database,
  ) {}

  /** GET /feed?limit=1..100 (default 30), newest first. */
  @Get(ApiRoutes.feed.path.slice(1))
  async feed(@Query({ schema: ApiRoutes.feed.query }) query: z.infer<typeof ApiRoutes.feed.query>): Promise<FeedResponse> {
    const events = await this.positions.recentEvents(query.limit);
    return ApiRoutes.feed.response.parse({ events });
  }

  @Get('pool/history')
  @Header('Cache-Control', 'public, max-age=30')
  async history() {
    const bucket = sql`floor(${poolSnapshots.ts} / 900)`;
    const rows = await this.db
      .selectDistinctOn([bucket], {
        time: poolSnapshots.ts,
        assets: poolSnapshots.assets,
        premiums: poolSnapshots.premiums,
        refunds: poolSnapshots.refunds,
      })
      .from(poolSnapshots)
      .where(gte(poolSnapshots.ts, Math.floor(Date.now() / 1000) - 86400))
      .orderBy(bucket, desc(poolSnapshots.ts));
    return { snapshots: rows };
  }

  /** GET /leaderboard: most money saved by mulligan. */
  @Get(ApiRoutes.leaderboard.path.slice(1))
  async leaderboard(): Promise<LeaderboardResponse> {
    const entries = await leaderboard(this.db, LEADERBOARD_SIZE);
    return ApiRoutes.leaderboard.response.parse({ entries });
  }
}
