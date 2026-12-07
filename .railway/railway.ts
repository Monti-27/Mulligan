import { defineRailway, postgres, preserve, project, redis, service } from "railway/iac";

const sharedBuild = "pnpm --filter @mulligan/schemas build && pnpm --filter @mulligan/sdk build";

export default defineRailway(() => {
  const db = postgres("Postgres");
  const cache = redis("Redis");
  const api = service("api", {
    build: sharedBuild + " && pnpm --filter backend build",
    preDeploy: "pnpm --filter backend exec drizzle-kit migrate",
    start: "pnpm --filter backend start:prod",
    healthcheck: "/health",
    env: {
      RAILPACK_NODE_VERSION: "24",
      NODE_ENV: "production",
      PORT: "4000",
      SOLANA_CLUSTER: "devnet",
      PROGRAM_ID: preserve(),
      DATABASE_URL: db.env.DATABASE_URL,
      UPSTASH_REDIS_REST_URL: "http://${{redis-http.RAILWAY_PRIVATE_DOMAIN}}:8080",
      UPSTASH_REDIS_REST_TOKEN: preserve(),
      CORS_ORIGINS: "https://${{web.RAILWAY_PUBLIC_DOMAIN}}",
      GAS_WALLET_MIN_SOL: preserve(),
      GAS_WALLET_SECRET: preserve(),
      EXECUTOR_SECRET: preserve(),
      HELIUS_RPC_URL: preserve(),
      HELIUS_WS_URL: preserve(),
      HELIUS_WEBHOOK_SECRET: preserve(),
      PRIVY_APP_ID: preserve(),
      PRIVY_APP_SECRET: preserve(),
      PRIVY_JWT_VERIFICATION_KEY: preserve(),
      PYTH_HERMES_URL: preserve(),
      PYTH_API_KEY: preserve(),
    },
  });
  const redisHttp = service("redis-http", {
    env: {
      SRH_MODE: "env",
      SRH_IPV6: "true",
      SRH_PORT: "8080",
      SRH_TOKEN: api.env.UPSTASH_REDIS_REST_TOKEN,
      SRH_CONNECTION_STRING: cache.env.REDIS_URL,
    },
  });
  const web = service("web", {
    build: sharedBuild + " && pnpm --filter frontend build",
    start: "pnpm --filter frontend exec next start --hostname 0.0.0.0",
    healthcheck: "/",
    env: {
      RAILPACK_NODE_VERSION: "24",
      PORT: "3000",
      NEXT_PUBLIC_PRIVY_APP_ID: api.env.PRIVY_APP_ID,
      NEXT_PUBLIC_API_URL: "https://${{api.RAILWAY_PUBLIC_DOMAIN}}",
      NEXT_PUBLIC_DATA_MODE: "live",
    },
  });
  return project("mulligan-devnet", { resources: [db, cache, redisHttp, api, web] });
});
