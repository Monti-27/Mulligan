import { z } from "zod";

const url = z.string().url();
const csv = z
  .string()
  .min(1)
  .transform((s) =>
    s
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  );

/**
 * Backend environment. Parsed once at boot; the app must refuse to start on a bad value.
 * Secrets are base58 or JSON-array encoded 64-byte keypairs.
 */
export const ServerEnv = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: csv,
  SOLANA_CLUSTER: z.enum(["devnet", "localnet", "mainnet-beta"]).default("devnet"),
  PROGRAM_ID: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
  HELIUS_RPC_URL: url,
  HELIUS_WS_URL: z.string().regex(/^wss?:\/\//),
  HELIUS_WEBHOOK_SECRET: z.string().min(16),
  GAS_WALLET_SECRET: z.string().min(32),
  GAS_WALLET_MIN_SOL: z.coerce.number().nonnegative().default(1),
  EXECUTOR_SECRET: z.string().min(32),
  PYTH_HERMES_URL: url,
  PYTH_API_KEY: z.string().min(1),
  PRIVY_APP_ID: z.string().min(1),
  PRIVY_APP_SECRET: z.string().min(1),
  PRIVY_JWT_VERIFICATION_KEY: z.string().min(1),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
  UPSTASH_REDIS_REST_URL: url,
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  /** Seconds a built-but-unsigned transaction stays valid in Redis. */
  PENDING_TX_TTL_S: z.coerce.number().int().positive().default(60),
  /** Per-user rate limits. */
  RATE_LIMIT_TRADES_PER_MIN: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_FAUCET_PER_DAY: z.coerce.number().int().positive().default(3),
  /** Executor safety scan interval and keeper intervals, in milliseconds. */
  EXECUTOR_SCAN_MS: z.coerce.number().int().positive().default(1000),
  KEEPER_SIGMA_MS: z.coerce.number().int().positive().default(60_000),
  KEEPER_SWEEP_MS: z.coerce.number().int().positive().default(30_000),
  /** Rolling window used for realized volatility, in minutes. */
  SIGMA_WINDOW_MINUTES: z.coerce.number().int().positive().default(1440),
});
export type ServerEnv = z.infer<typeof ServerEnv>;

/** Frontend public environment (NEXT_PUBLIC_*). */
export const PublicEnv = z.object({
  /** paper = real market data, fills simulated in the browser. live = the NestJS backend. "mock" is accepted as an old alias. */
  NEXT_PUBLIC_DATA_MODE: z.preprocess((v) => (v === "mock" ? "paper" : v), z.enum(["paper", "live"]).default("paper")),
  NEXT_PUBLIC_API_URL: url.optional(),
  NEXT_PUBLIC_PRIVY_APP_ID: z.string().min(1).optional(),
});
export type PublicEnv = z.infer<typeof PublicEnv>;
