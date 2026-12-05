import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { HELIUS_WEBHOOK_AUTH_HEADER, HELIUS_WEBHOOK_PATH, type ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG } from '../../contracts/index.js';
import { HeliusWebhookPayload } from '../../infra/helius/helius-payload.js';
import { isAuthorizedWebhook } from '../../infra/helius/webhook-auth.js';
import { IndexerService, type IngestResult } from './indexer.service.js';

@Controller()
export class HeliusWebhookController {
  constructor(
    private readonly indexer: IndexerService,
    @Inject(APP_CONFIG) private readonly env: ServerEnv,
  ) {}

  /** POST /webhooks/helius. The auth header must equal HELIUS_WEBHOOK_SECRET exactly. */
  @Post(HELIUS_WEBHOOK_PATH.slice(1))
  @HttpCode(200)
  async receive(
    @Headers(HELIUS_WEBHOOK_AUTH_HEADER) authorization: string | undefined,
    @Body() body: unknown,
  ): Promise<IngestResult> {
    if (!isAuthorizedWebhook(authorization, this.env.HELIUS_WEBHOOK_SECRET)) {
      throw new UnauthorizedException('bad webhook authorization');
    }
    const payload = HeliusWebhookPayload.safeParse(body);
    if (!payload.success) throw new BadRequestException('unrecognized Helius webhook payload');
    return this.indexer.ingest(payload.data);
  }
}
