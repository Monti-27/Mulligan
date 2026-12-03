import { Controller, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureHttpApp } from '../../common/http-setup.js';
import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
} from './access-token-verifier.js';
import { Authed, UserId } from './authed.decorator.js';
import { PrivyAuthGuard } from './privy-auth.guard.js';
import { RateLimitGuard, RateLimitService } from './rate-limit.js';

@Controller()
class ProbeController {
  @Post('/open')
  @Authed()
  open(@UserId() userId: string) {
    return { userId };
  }

  @Post('/limited')
  @Authed({ rateLimit: 'faucet' })
  limited(@UserId() userId: string) {
    return { userId };
  }
}

describe('PrivyAuthGuard', () => {
  let app: INestApplication;
  const verifier: AccessTokenVerifier = {
    verify: vi.fn(async (token: string) => {
      if (token !== 'good-token') throw new Error('bad signature');
      return { userId: 'did:privy:alice' };
    }),
  };
  const limits = {
    check: vi.fn(async () => ({ success: true, reset: Date.now() + 1000 })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
      providers: [
        { provide: ACCESS_TOKEN_VERIFIER, useValue: verifier },
        { provide: RateLimitService, useValue: limits },
        PrivyAuthGuard,
        RateLimitGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureHttpApp(app, { CORS_ORIGINS: ['http://localhost:3000'] });
    await app.init();
  });

  afterAll(() => app.close());

  it('rejects a missing token with ApiError 401', async () => {
    const res = await request(app.getHttpServer()).post('/open');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'unauthorized',
      message: 'Missing bearer token',
    });
  });

  it('rejects a malformed authorization header', async () => {
    const res = await request(app.getHttpServer())
      .post('/open')
      .set('authorization', 'Basic abc');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('unauthorized');
  });

  it('rejects an invalid token', async () => {
    const res = await request(app.getHttpServer())
      .post('/open')
      .set('authorization', 'Bearer forged');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      code: 'unauthorized',
      message: 'Invalid or expired session, sign in again',
    });
  });

  it('accepts a valid token and exposes the Privy user id', async () => {
    const res = await request(app.getHttpServer())
      .post('/open')
      .set('authorization', 'Bearer good-token');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ userId: 'did:privy:alice' });
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('applies the per-user rate limit after auth', async () => {
    limits.check.mockResolvedValueOnce({
      success: false,
      reset: Date.now() + 30_000,
    });
    const res = await request(app.getHttpServer())
      .post('/limited')
      .set('authorization', 'Bearer good-token');
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('rate_limited');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(limits.check).toHaveBeenLastCalledWith('faucet', 'did:privy:alice');
  });
});
