import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as Y from 'yjs';
import { getAuth } from '@/server/auth';
import { setDatabase, type Database } from '@/server/db/client';
import * as schema from '@/server/db/schema';
import { loadDocument } from '@/server/documents/store';
import { TEXT_FIELD } from '@/shared/editor-schema';
import type { ShareRole } from '@/shared/policy';

/*
 * Integration tests run the real route handlers on a real Postgres (PGlite, in this process) with the real
 * migrations and real sessions. Only the network is missing.
 */

const ORIGIN = 'http://localhost:3000';

export async function startDatabase(): Promise<Database> {
  const database = drizzle(new PGlite(), { schema });
  await migrate(database, { migrationsFolder: 'drizzle' });
  setDatabase(database as unknown as Database);
  return database as unknown as Database;
}

/** Any route handler, whatever its path parameters are. */
export type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

export interface Reply<T = unknown> {
  status: number;
  body: T;
  response: Response;
}

interface CallOptions {
  params?: Record<string, string>;
  json?: unknown;
  form?: FormData;
  query?: string;
  headers?: Record<string, string>;
}

export class TestUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly cookie: string;

  constructor(id: string, name: string, email: string, cookie: string) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.cookie = cookie;
  }

  async raw(handler: Handler, method: string, { params, json, form, query = '', headers = {} }: CallOptions = {}): Promise<Response> {
    const request = new Request(`${ORIGIN}/api/test${query}`, {
      method,
      headers: { cookie: this.cookie, origin: ORIGIN, ...headers },
      ...(json !== undefined && { body: JSON.stringify(json) }),
      ...(form && { body: form }),
    });
    // Like Next.js: undefined when the path has no parameters.
    return handler(request, { params: Promise.resolve(params as never) });
  }

  async call<T = unknown>(handler: Handler, method: string, options: CallOptions = {}): Promise<Reply<T>> {
    const response = await this.raw(handler, method, options);
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : undefined) as T, response };
  }
}

let counter = 0;

export async function newUser(name: string): Promise<TestUser> {
  counter += 1;
  const email = `${name.toLowerCase().replace(/\W+/g, '.')}.${counter}@example.test`;
  const response = await getAuth().handler(new Request(`${ORIGIN}/api/auth/sign-up/email`, {
    method: 'POST',
    // A new address each time keeps the sign-up limit out of tests that aren't about it.
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': `10.0.${Math.floor(counter / 250)}.${counter % 250}` },
    body: JSON.stringify({ name, email, password: 'a-long-password' }),
  }));
  if (!response.ok) throw new Error(`Sign-up failed: ${await response.text()}`);
  const { user } = (await response.json()) as { user: { id: string } };
  return new TestUser(user.id, name, email, cookieFrom(response));
}

export const cookieFrom = (response: Response): string =>
  response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');

export async function share(database: Database, documentId: string, user: TestUser, role: ShareRole): Promise<void> {
  await database.insert(schema.documentShares).values({ documentId, userId: user.id, role });
}

/** One paragraph per line. */
export const textContent = (...lines: string[]) => ({
  type: 'doc',
  content: lines.map((text) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })),
});

/** The document as a browser that opens it now would receive it. */
export const openState = async (database: Database, documentId: string): Promise<Uint8Array> =>
  Y.encodeStateAsUpdate((await loadDocument(database, documentId)).doc);

/** An edit made by a browser that has `state` open: adds a paragraph at the end. */
export function editAdding(state: Uint8Array, text: string): string {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, state);
  const before = Y.encodeStateVector(doc);
  const paragraph = new Y.XmlElement('paragraph');
  paragraph.insert(0, [new Y.XmlText(text)]);
  const type = doc.getXmlFragment(TEXT_FIELD);
  type.insert(type.length, [paragraph]);
  return Buffer.from(Y.encodeStateAsUpdate(doc, before)).toString('base64');
}
