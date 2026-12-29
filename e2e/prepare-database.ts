import { execSync } from 'node:child_process';

/** Fresh demo data for every run. */
export default function prepareDatabase(): void {
  const url = process.env.E2E_DATABASE_URL ?? 'postgres://draftroom@127.0.0.1:5433/draftroom_e2e';
  const env = { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url };
  for (const script of ['db:migrate', 'db:reset-demo']) execSync(`npm run -s ${script}`, { env, stdio: 'inherit' });
}
