import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export const DB = Symbol('DB');

export function createDatabase(url: string) {
  const pool = new pg.Pool({ connectionString: url });
  // A dropped connection with no listener would stop the process. The pool only
  // listens to idle ones, so also listen to every connection it opens.
  const log = (error: Error) => console.error('Database connection lost:', error.message);
  pool.on('error', log);
  pool.on('connect', (client) => client.on('error', log));
  return drizzle(pool, { schema });
}

export type Database = ReturnType<typeof createDatabase>;
