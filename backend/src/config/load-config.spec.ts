import { InvalidEnvError, parseServerEnv } from './load-config.js';

const validEnv = (): NodeJS.ProcessEnv => ({
  CORS_ORIGINS: 'http://localhost:3000, https://mulligan.example',
  PROGRAM_ID: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
  HELIUS_RPC_URL: 'https://devnet.helius-rpc.com/?api-key=k',
  HELIUS_WS_URL: 'wss://devnet.helius-rpc.com/?api-key=k',
  HELIUS_WEBHOOK_SECRET: 'a-long-enough-webhook-secret',
  GAS_WALLET_SECRET: 'x'.repeat(64),
  EXECUTOR_SECRET: 'y'.repeat(64),
  PYTH_HERMES_URL: 'https://hermes.pyth.network',
  PYTH_API_KEY: 'pyth',
  PRIVY_APP_ID: 'app',
  PRIVY_APP_SECRET: 'secret',
  PRIVY_JWT_VERIFICATION_KEY: 'key',
  DATABASE_URL: 'postgresql://u:p@host:5432/db',
  UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: 'token',
});

describe('parseServerEnv', () => {
  it('parses a valid env and applies defaults', () => {
    const env = parseServerEnv(validEnv());
    expect(env.CORS_ORIGINS).toEqual([
      'http://localhost:3000',
      'https://mulligan.example',
    ]);
    expect(env.PORT).toBe(4000);
    expect(env.PENDING_TX_TTL_S).toBe(60);
    expect(env.RATE_LIMIT_FAUCET_PER_DAY).toBe(3);
  });

  it('treats blank values as unset so defaults apply', () => {
    const env = parseServerEnv({
      ...validEnv(),
      PENDING_TX_TTL_S: '',
      RATE_LIMIT_TRADES_PER_MIN: '  ',
    });
    expect(env.PENDING_TX_TTL_S).toBe(60);
    expect(env.RATE_LIMIT_TRADES_PER_MIN).toBe(30);
  });

  it('refuses a missing required key with a readable error', () => {
    const { PROGRAM_ID: _drop, ...rest } = validEnv();
    expect(() => parseServerEnv(rest)).toThrow(InvalidEnvError);
    try {
      parseServerEnv(rest);
    } catch (error) {
      expect(
        (error as InvalidEnvError).problems.some((p) =>
          p.startsWith('PROGRAM_ID:'),
        ),
      ).toBe(true);
      expect((error as Error).message).toContain('Invalid server environment');
    }
  });

  it('refuses malformed values and never echoes them', () => {
    const secret = 'short';
    const bad = {
      ...validEnv(),
      HELIUS_RPC_URL: 'not a url',
      GAS_WALLET_SECRET: secret,
      PORT: '-1',
    };
    let caught: InvalidEnvError | undefined;
    try {
      parseServerEnv(bad);
    } catch (error) {
      caught = error as InvalidEnvError;
    }
    expect(caught).toBeInstanceOf(InvalidEnvError);
    const paths = caught!.problems.map((p) => p.split(':')[0]);
    expect(paths).toEqual(
      expect.arrayContaining(['HELIUS_RPC_URL', 'GAS_WALLET_SECRET', 'PORT']),
    );
    expect(caught!.message).not.toContain(secret);
  });
});
