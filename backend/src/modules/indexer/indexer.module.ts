import { Module } from '@nestjs/common';
import { HeliusWebhookController } from './helius-webhook.controller.js';
import { IndexerService } from './indexer.service.js';
import { PositionRepo } from './position.repo.js';

/** Owner: A3. Helius webhook -> chain re-read -> Postgres read model + stream events. */
@Module({
  controllers: [HeliusWebhookController],
  providers: [IndexerService, PositionRepo],
  exports: [IndexerService, PositionRepo],
})
export class IndexerModule {}
