import { and, eq } from 'drizzle-orm';
import { afterEach, beforeAll, expect, test } from 'vitest';
import * as Y from 'yjs';
import * as documentRoute from '@/app/api/documents/[id]/route';
import * as streamRoute from '@/app/api/documents/[id]/stream/route';
import * as syncRoute from '@/app/api/documents/[id]/sync/route';
import type { Database } from '@/server/db/client';
import { documentShares } from '@/server/db/schema';
import { createDocument } from '@/server/documents/store';
import type { OpenTab } from '@/shared/contracts';
import { TEXT_FIELD } from '@/shared/editor-schema';
import { editAdding, newUser, openState, share, startDatabase, textContent, type TestUser } from './harness';

let database: Database;
let owner: TestUser;
let friend: TestUser;
const connections: Connection[] = [];

beforeAll(async () => {
  database = await startDatabase();
  [owner, friend] = [await newUser('Nadia Rahman'), await newUser('Tom Becker')];
});

afterEach(async () => {
  await Promise.all(connections.splice(0).map((connection) => connection.close()));
});

interface LiveEvent {
  event: string;
  data: Record<string, unknown>;
  id: number | null;
}

/** Reads a live connection the way EventSource does. */
class Connection {
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private readonly waiting: LiveEvent[] = [];
  private buffer = '';
  ended = false;

  constructor(response: Response) {
    this.reader = response.body!.getReader();
    connections.push(this);
  }

  /** The next event with this name; earlier ones with other names are skipped. */
  async next(name: string): Promise<LiveEvent> {
    for (;;) {
      const found = this.waiting.shift();
      if (found?.event === name) return found;
      if (found) continue;
      const { done, value } = await this.reader.read();
      if (done) {
        this.ended = true;
        throw new Error(`The connection ended before "${name}" arrived.`);
      }
      this.buffer += new TextDecoder().decode(value);
      const blocks = this.buffer.split('\n\n');
      this.buffer = blocks.pop()!;
      for (const block of blocks) {
        const field = (key: string) => block.split('\n').find((line) => line.startsWith(`${key}: `))?.slice(key.length + 2);
        const event = field('event');
        if (event) this.waiting.push({ event, data: JSON.parse(field('data')!), id: field('id') ? Number(field('id')) : null });
      }
    }
  }

  async untilEnd(): Promise<void> {
    while (!this.ended) this.ended = (await this.reader.read()).done;
  }

  close = () => this.reader.cancel().catch(() => undefined);
}

async function sharedDocument(role: 'viewer' | 'commenter' | 'editor' = 'viewer') {
  const id = await createDocument(database, { ownerId: owner.id, title: 'Live', content: textContent('Start.') });
  await share(database, id, friend, role);
  return id;
}

const connect = async (user: TestUser, id: string, query = '?since=0', headers: Record<string, string> = {}) =>
  new Connection(await user.raw(streamRoute.GET, 'GET', { params: { id }, query, headers }));

const save = async (user: TestUser, id: string, text: string) => {
  const update = editAdding(await openState(database, id), text);
  return user.call<{ seq: number }>(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update } });
};

const textIn = (data: LiveEvent['data']) => {
  const doc = new Y.Doc();
  return { doc, apply: (state: Uint8Array) => {
    Y.applyUpdate(doc, state);
    Y.applyUpdate(doc, Buffer.from(String(data.update), 'base64'));
    return doc.getXmlFragment(TEXT_FIELD).toString();
  } };
};

test('text saved by one person reaches another person’s open document', async () => {
  const id = await sharedDocument();
  const state = await openState(database, id);
  const connection = await connect(friend, id);
  expect((await connection.next('ready')).data).toEqual({ role: 'viewer' });

  const saved = await save(owner, id, 'Written by Nadia.');
  const update = await connection.next('update');
  expect(update.id).toBe(saved.body.seq);
  expect(textIn(update.data).apply(state)).toContain('Written by Nadia.');
});

test('a browser that reconnects receives only what it missed', async () => {
  const id = await sharedDocument();
  const first = await save(owner, id, 'Seen before the connection dropped.');
  const state = await openState(database, id);
  await save(owner, id, 'Missed one.');
  const last = await save(owner, id, 'Missed two.');

  // EventSource sends this header by itself; it wins over the address, which still has the first number.
  const connection = await connect(friend, id, '?since=0', { 'last-event-id': String(first.body.seq) });
  const update = await connection.next('update');
  expect(update.id).toBe(last.body.seq);
  const text = textIn(update.data).apply(state);
  expect(text).toContain('Missed one.');
  expect(text).toContain('Missed two.');
});

test('people are shown with the name on their account, whatever their browser sends', async () => {
  const id = await sharedDocument();
  const connection = await connect(owner, id);
  await friend.call(syncRoute.POST, 'POST', {
    params: { id }, json: { clientId: 77, presence: { cursor: null, user: { name: 'Nadia Rahman' } } },
  });
  const { tabs } = (await connection.next('people')).data as { tabs: OpenTab[] };
  expect(tabs).toHaveLength(1);
  expect(tabs[0]).toMatchObject({ clientId: 77, user: { id: friend.id, name: 'Tom Becker' } });
  expect(JSON.stringify(tabs)).not.toContain(friend.email);
});

test('a role change is applied while the document is open', async () => {
  const id = await sharedDocument('editor');
  const connection = await connect(friend, id);
  await connection.next('ready');
  await database.update(documentShares).set({ role: 'viewer' }).where(and(eq(documentShares.documentId, id), eq(documentShares.userId, friend.id)));
  expect((await connection.next('access')).data).toEqual({ role: 'viewer' });
  expect((await save(friend, id, 'Too late.')).status).toBe(403);
});

test('removing someone ends their open connection, and nothing written later reaches them', async () => {
  const id = await sharedDocument();
  const connection = await connect(friend, id);
  await connection.next('ready');
  await database.delete(documentShares).where(and(eq(documentShares.documentId, id), eq(documentShares.userId, friend.id)));
  await save(owner, id, 'Private from now on.');
  expect((await connection.next('access')).data).toEqual({ role: null });
  await connection.untilEnd();
  expect((await friend.call(streamRoute.GET, 'GET', { params: { id } })).status).toBe(404);
});

test('moving a document to Trash closes it for collaborators', async () => {
  const id = await sharedDocument('editor');
  const connection = await connect(friend, id);
  await connection.next('ready');
  await owner.call(documentRoute.DELETE, 'DELETE', { params: { id } });
  expect((await connection.next('access')).data).toEqual({ role: null });
  await connection.untilEnd();
});
