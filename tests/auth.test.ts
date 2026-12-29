import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, test } from 'vitest';
import * as authRoute from '@/app/api/auth/[...all]/route';
import * as documentsRoute from '@/app/api/documents/route';
import type { Database } from '@/server/db/client';
import { account, session } from '@/server/db/schema';
import { cookieFrom, newUser, startDatabase, TestUser } from './harness';

const ORIGIN = 'http://localhost:3000';
let database: Database;
let nadia: TestUser;

beforeAll(async () => {
  database = await startDatabase();
  nadia = await newUser('Nadia Rahman');
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  authRoute.POST(new Request(`${ORIGIN}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': '192.0.2.1', ...headers },
    body: JSON.stringify(body),
  }));

const list = (cookie: string) => new TestUser('', '', '', cookie).call(documentsRoute.GET, 'GET');

describe('signing in', () => {
  test('the session cookie is hidden from scripts and other sites, and opens the app', async () => {
    const response = await post('sign-in/email', { email: nadia.email, password: 'a-long-password' });
    expect(response.status).toBe(200);
    const [cookie] = response.headers.getSetCookie();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect((await list(cookieFrom(response))).status).toBe(200);
  });

  test('a wrong password and an unknown email get the same answer', async () => {
    const wrong = await post('sign-in/email', { email: nadia.email, password: 'not-the-password' });
    const unknown = await post('sign-in/email', { email: 'nobody@example.test', password: 'not-the-password' });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  test('passwords are stored as salted hashes', async () => {
    const again = await newUser('Same Password');
    const hashes = await Promise.all([nadia, again].map(async (user) =>
      (await database.select().from(account).where(eq(account.userId, user.id)))[0]!.password));
    expect(hashes[0]).not.toContain('a-long-password');
    expect(hashes[0]).not.toBe(hashes[1]);
  });

  test('short passwords and used emails are refused', async () => {
    expect((await post('sign-up/email', { name: 'Kim', email: 'kim@example.test', password: 'short' })).status).toBe(400);
    expect((await post('sign-up/email', { name: 'Kim', email: nadia.email, password: 'a-long-password' })).status).toBe(422);
  });

  test('guessing is limited to ten tries a minute from one address', async () => {
    const from = { 'x-forwarded-for': '192.0.2.99' };
    const statuses = [];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      statuses.push((await post('sign-in/email', { email: nadia.email, password: `guess-${attempt}-xx` }, from)).status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});

describe('sessions', () => {
  test('signing out ends the session at once, even for a copied cookie', async () => {
    const user = await newUser('Leaving Soon');
    expect((await list(user.cookie)).status).toBe(200);
    expect((await post('sign-out', {}, { cookie: user.cookie })).status).toBe(200);
    expect((await list(user.cookie)).status).toBe(401);
  });

  test('an expired session is refused', async () => {
    const user = await newUser('Away Too Long');
    await database.update(session).set({ expiresAt: new Date(Date.now() - 1_000) }).where(eq(session.userId, user.id));
    expect((await list(user.cookie)).status).toBe(401);
  });

  test('a changed cookie is refused', async () => {
    const [name, value] = nadia.cookie.split('=');
    expect((await list(`${name}=${value!.slice(0, 5)}x${value!.slice(6)}`)).status).toBe(401);
  });

  test('changes sent from another site are refused even with a valid session', async () => {
    const options = { json: { title: 'Planted' } };
    expect((await nadia.call(documentsRoute.POST, 'POST', { ...options, headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect((await nadia.call(documentsRoute.POST, 'POST', options)).status).toBe(201);
  });
});
