import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { loadLocalEnv } from './env';

loadLocalEnv();
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL (see .env.example).');

const pool = new Pool({ connectionString, max: 1 });
await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
await pool.end();
console.log('Database is up to date.');
