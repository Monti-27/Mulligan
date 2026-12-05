import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { ServerEnv } from '@mulligan/schemas';
import { isAuthorizedWebhook } from '../../infra/helius/webhook-auth.js';
import { HeliusWebhookController } from './helius-webhook.controller.js';
import type { IndexerService } from './indexer.service.js';

const SECRET = 'a-very-long-webhook-secret-123';

function setup() {
  const ingest = vi.fn().mockResolvedValue({ transactions: 0, positions: 0 });
  const indexer = { ingest } as unknown as IndexerService;
  const env = { HELIUS_WEBHOOK_SECRET: SECRET } as ServerEnv;
  return { controller: new HeliusWebhookController(indexer, env), ingest };
}

describe('isAuthorizedWebhook', () => {
  it('accepts only the exact secret', () => {
    expect(isAuthorizedWebhook(SECRET, SECRET)).toBe(true);
    expect(isAuthorizedWebhook(`${SECRET}x`, SECRET)).toBe(false);
    expect(isAuthorizedWebhook(SECRET.slice(0, -1), SECRET)).toBe(false);
    expect(isAuthorizedWebhook(`Bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isAuthorizedWebhook('', SECRET)).toBe(false);
    expect(isAuthorizedWebhook(undefined, SECRET)).toBe(false);
    expect(isAuthorizedWebhook(['x'], SECRET)).toBe(false);
  });
});

describe('POST /webhooks/helius', () => {
  it.each([undefined, '', 'wrong', `${SECRET} `, SECRET.toUpperCase()])(
    'rejects authorization %j with 401 before touching the payload',
    async (header) => {
      const { controller, ingest } = setup();
      await expect(controller.receive(header, [])).rejects.toBeInstanceOf(UnauthorizedException);
      expect(ingest).not.toHaveBeenCalled();
    },
  );

  it('rejects a malformed body with 400', async () => {
    const { controller, ingest } = setup();
    await expect(controller.receive(SECRET, { not: 'an array' })).rejects.toBeInstanceOf(BadRequestException);
    expect(ingest).not.toHaveBeenCalled();
  });

  it('ingests a valid payload with the right secret', async () => {
    const { controller, ingest } = setup();
    await expect(controller.receive(SECRET, [])).resolves.toEqual({ transactions: 0, positions: 0 });
    expect(ingest).toHaveBeenCalledWith([]);
  });
});
