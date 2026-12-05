import { Module } from '@nestjs/common';
import { IndexerModule } from '../indexer/indexer.module.js';
import { FeedController } from './feed.controller.js';

/** Owner: A3. Public reads of the indexed read model: live feed and leaderboard. */
@Module({
  imports: [IndexerModule],
  controllers: [FeedController],
})
export class FeedModule {}
