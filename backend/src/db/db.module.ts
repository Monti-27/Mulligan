import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { ServerEnv } from '@mulligan/schemas';
import { APP_CONFIG } from '../contracts/index.js';
import * as schema from './schema.js';
import { DB, type Database } from './db.tokens.js';

const PG_CLIENT = Symbol('PG_CLIENT');

/**
 * DATABASE_URL is Supabase's session pooler (IPv4, keeps prepared statements). postgres-js
 * connects lazily, so boot does not wait on the database.
 */
@Injectable()
class PgLifecycle implements OnApplicationShutdown {
  constructor(@Inject(PG_CLIENT) private readonly client: postgres.Sql) {}

  async onApplicationShutdown(): Promise<void> {
    await this.client.end();
  }
}

/** Owner: A3. Global so the indexer, price, feed and keeper modules share one pool. */
@Global()
@Module({
  providers: [
    {
      provide: PG_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (env: ServerEnv) => postgres(env.DATABASE_URL),
    },
    {
      provide: DB,
      inject: [PG_CLIENT],
      useFactory: (client: postgres.Sql): Database => drizzle(client, { schema }),
    },
    PgLifecycle,
  ],
  exports: [DB],
})
export class DbModule {}
