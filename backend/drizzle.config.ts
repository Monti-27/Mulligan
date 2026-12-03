import { defineConfig } from 'drizzle-kit';

/**
 * Owner: A3. `drizzle-kit generate` needs no database; `drizzle-kit migrate` reads DATABASE_URL
 * (Supabase session pooler string).
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  strict: true,
  verbose: true,
});
