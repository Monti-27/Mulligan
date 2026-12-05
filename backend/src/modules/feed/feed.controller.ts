import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiRoutes, type FeedResponse, type LeaderboardResponse } from '@mulligan/schemas';
import type { z } from 'zod';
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

  /** GET /leaderboard: most money saved by mulligan. */
  @Get(ApiRoutes.leaderboard.path.slice(1))
  async leaderboard(): Promise<LeaderboardResponse> {
    const entries = await leaderboard(this.db, LEADERBOARD_SIZE);
    return ApiRoutes.leaderboard.response.parse({ entries });
  }
}
