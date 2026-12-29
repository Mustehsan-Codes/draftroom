import { attachDatabasePool } from '@vercel/functions';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import * as schema from './schema';

/** Also satisfied by a transaction, so services can take either. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

const store = globalThis as typeof globalThis & { draftroomDatabase?: Database };

function connect(): Database {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local first.');
  const pool = new Pool({ connectionString, max: 8, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 });
  // The database closes idle connections when it sleeps. The pool replaces them; without a listener the process would exit.
  pool.on('error', (error) => console.warn(JSON.stringify({ level: 'warn', event: 'idle_connection_closed', message: error.message })));
  // On Vercel, lets idle connections close before an instance is suspended. Does nothing elsewhere.
  attachDatabasePool(pool);
  return drizzle(pool, { schema });
}

export function db(): Database {
  return (store.draftroomDatabase ??= connect());
}

/** Lets tests run the same code on an in-process Postgres. */
export function setDatabase(database: Database): void {
  store.draftroomDatabase = database;
}
