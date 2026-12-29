import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { PERSON_COLORS, PRODUCT } from '@/shared/product';
import { db } from './db/client';
import * as schema from './db/schema';

const DAY = 60 * 60 * 24;

function siteOrigins(): [string, ...string[]] {
  const { BETTER_AUTH_URL, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_BRANCH_URL, VERCEL_URL } = process.env;
  const hosted = [VERCEL_PROJECT_PRODUCTION_URL, VERCEL_BRANCH_URL, VERCEL_URL].filter(Boolean).map((host) => `https://${host}`);
  const [first = 'http://localhost:3000', ...rest] = BETTER_AUTH_URL ? [BETTER_AUTH_URL, ...hosted] : hosted;
  return [first, ...rest];
}

function createAuth() {
  const [baseURL, ...otherOrigins] = siteOrigins();
  return betterAuth({
    appName: PRODUCT.name,
    baseURL,
    trustedOrigins: otherOrigins,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: 'pg', schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true },
    user: {
      additionalFields: {
        color: { type: 'string', required: false, input: false },
        isDemo: { type: 'boolean', required: false, defaultValue: false, input: false },
      },
    },
    // Every request reads the session from the database, so signing out takes effect at once.
    session: { expiresIn: 7 * DAY, updateAge: DAY, cookieCache: { enabled: false } },
    // Kept in Postgres because server instances share no memory.
    rateLimit: {
      enabled: true,
      storage: 'database',
      customRules: { '/sign-in/email': { window: 60, max: 10 }, '/sign-up/email': { window: 3600, max: 20 } },
    },
    // Vercel overwrites this header, so a visitor can't choose their own address.
    advanced: { ipAddress: { ipAddressHeaders: ['x-forwarded-for'] } },
    databaseHooks: {
      user: {
        create: {
          before: async (data) => ({
            data: { ...data, color: PERSON_COLORS[Math.floor(Math.random() * PERSON_COLORS.length)] },
          }),
        },
      },
    },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so building the app needs no database. */
export function getAuth() {
  return (auth ??= createAuth());
}

export interface Caller {
  id: string;
  name: string;
  email: string;
  color: string;
}

export async function getCaller(headers: Headers): Promise<Caller | null> {
  const result = await getAuth().api.getSession({ headers });
  if (!result) return null;
  const { id, name, email, color } = result.user;
  return { id, name, email, color: color ?? PERSON_COLORS[0] };
}
