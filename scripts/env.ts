import { existsSync } from 'node:fs';

/** Next.js reads .env.local by itself; scripts have to ask. Values that are already set win. */
export function loadLocalEnv(): void {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local');
}
