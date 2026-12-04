import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type * as schema from './schema.js';

/** Drizzle database for A3 modules (and anyone else who imports it). Provided by the global DbModule. */
export const DB = Symbol('DB');

export type Database = PostgresJsDatabase<typeof schema>;
