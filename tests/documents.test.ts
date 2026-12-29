import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, test } from 'vitest';
import * as documentRoute from '@/app/api/documents/[id]/route';
import * as duplicateRoute from '@/app/api/documents/[id]/duplicate/route';
import * as restoreRoute from '@/app/api/documents/[id]/restore/route';
import * as syncRoute from '@/app/api/documents/[id]/sync/route';
import * as documentsRoute from '@/app/api/documents/route';
import type { Database } from '@/server/db/client';
import { documents, documentUpdates, documentVersions } from '@/server/db/schema';
import { createDocument, loadDocument, yDocToContent } from '@/server/documents/store';
import type { DocumentPage, DocumentWithContent } from '@/shared/contracts';
import { documentSchema, plainTextOf } from '@/shared/editor-schema';
import { editAdding, newUser, openState, share, startDatabase, textContent, type TestUser } from './harness';

let database: Database;
let owner: TestUser;
let friend: TestUser;

beforeAll(async () => {
  database = await startDatabase();
  owner = await newUser('Olivia Owner');
  friend = await newUser('Femi Friend');
});

const make = (title: string, ...lines: string[]) => createDocument(database, { ownerId: owner.id, title, content: textContent(...lines) });
const textOf = async (id: string) => plainTextOf(yDocToContent((await loadDocument(database, id)).doc));
const list = async (user: TestUser, query = '') => (await user.call<DocumentPage>(documentsRoute.GET, 'GET', { query })).body.items.map((item) => item.title);

describe('creating and reading', () => {
  test('a new document belongs to its creator and starts empty', async () => {
    const created = await owner.call<{ id: string }>(documentsRoute.POST, 'POST', { json: { title: 'Plan' } });
    expect(created.status).toBe(201);
    const { body } = await owner.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id: created.body.id } });
    expect(body).toMatchObject({ title: 'Plan', role: 'owner', owner: { id: owner.id }, content: { type: 'doc', content: [{ type: 'paragraph' }] } });
  });

  test('formatting survives being stored and read back', async () => {
    const content = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2, textAlign: 'center' }, content: [{ type: 'text', text: 'Title' }] },
        { type: 'paragraph', attrs: { textAlign: null }, content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'bold' }, { type: 'text', text: ' and ' }, { type: 'text', marks: [{ type: 'underline' }], text: 'underlined' }] },
        { type: 'orderedList', attrs: { start: 1, type: null }, content: [{ type: 'listItem', content: [{ type: 'paragraph', attrs: { textAlign: null }, content: [{ type: 'text', text: 'first' }] }] }] },
      ],
    };
    const id = await createDocument(database, { ownerId: owner.id, title: 'Formatted', content });
    const { body } = await owner.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id } });
    // Reading through the schema fills in attributes that are left at their default.
    expect(documentSchema.nodeFromJSON(body.content).eq(documentSchema.nodeFromJSON(content))).toBe(true);
  });

  test('an empty title is refused with the field named', async () => {
    const { status, body } = await owner.call(documentsRoute.POST, 'POST', { json: { title: '   ' } });
    expect(status).toBe(422);
    expect(body).toMatchObject({ error: { code: 'invalid_input', fields: { title: 'Enter a title.' } } });
  });
});

describe('lists and search', () => {
  test('separates own, shared and deleted documents', async () => {
    const id = await make('Only for lists');
    await share(database, id, friend, 'viewer');
    expect(await list(owner, '?view=mine')).toContain('Only for lists');
    expect(await list(friend, '?view=mine')).not.toContain('Only for lists');
    expect(await list(friend, '?view=shared')).toEqual(['Only for lists']);
    await owner.call(documentRoute.DELETE, 'DELETE', { params: { id } });
    expect(await list(friend, '?view=shared')).toEqual([]);
    expect(await list(owner, '?view=mine')).not.toContain('Only for lists');
    expect(await list(owner, '?view=trash')).toContain('Only for lists');
  });

  test('finds text that was typed a moment ago, and treats % as an ordinary character', async () => {
    const id = await make('Budget', 'Numbers');
    const update = editAdding(await openState(database, id), 'We saved 40% on hosting');
    await owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update } });
    expect(await list(owner, `?search=${encodeURIComponent('saved 40%')}`)).toEqual(['Budget']);
    expect(await list(owner, `?search=${encodeURIComponent('%')}`)).toEqual(['Budget']);
  });

  test('finds words in any order, and suggests matching titles first', async () => {
    const tester = await newUser('Tess Tester');
    await createDocument(database, { ownerId: tester.id, title: 'Testing area' });
    await createDocument(database, { ownerId: tester.id, title: 'Area map' });
    await createDocument(database, { ownerId: tester.id, title: 'Plans', content: textContent('An area for testing') });
    const search = async (query: string) => (await list(tester, `?${new URLSearchParams({ sort: 'match', search: query })}`));
    expect(await search('area testing')).toEqual(['Testing area', 'Plans']);
    expect(await search('AREA')).toEqual(['Area map', 'Testing area', 'Plans']);
    expect(await search('te ar')).toEqual(['Testing area', 'Plans']);
    expect(await search('area missing')).toEqual([]);
  });

  test('pages through a long list without repeating or skipping', async () => {
    const collector = await newUser('Cora Collector');
    for (let index = 0; index < 30; index += 1) await createDocument(database, { ownerId: collector.id, title: `Note ${index}` });
    const page = async (query: string) => (await collector.call<DocumentPage>(documentsRoute.GET, 'GET', { query })).body;
    const pages = [await page(''), await page('?page=2'), await page('?page=3')];
    expect(pages.map((one) => [one.page, one.items.length, one.total])).toEqual([[1, 12, 30], [2, 12, 30], [3, 6, 30]]);
    expect(new Set(pages.flatMap((one) => one.items).map((item) => item.id)).size).toBe(30);
    expect((await page('?pageSize=24&page=2')).items).toHaveLength(6);
    // A page that is gone, for example after its last document was deleted, gives the last page there is.
    expect(await page('?page=9')).toMatchObject({ page: 3, total: 30 });
    for (const query of ['?page=0', '?page=x', '?pageSize=1000']) expect((await collector.call(documentsRoute.GET, 'GET', { query })).status).toBe(422);
  });

  test('sorts by title or by creation date across pages', async () => {
    const librarian = await newUser('Lena Librarian');
    const titles = Array.from({ length: 27 }, (_, index) => `${index % 2 ? 'Report' : 'report'} v1.${String((index * 7) % 27).padStart(2, '0')}`);
    for (const title of titles) await createDocument(database, { ownerId: librarian.id, title });
    const all = async (query: string) => (await Promise.all([1, 2, 3].map((page) => list(librarian, `?${query}&page=${page}`)))).flat();
    const fromA = [...titles].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1));
    expect(await all('sort=title')).toEqual(fromA);
    expect(await all('sort=title&order=desc')).toEqual(fromA.toReversed());
    expect(await all('sort=created')).toEqual((await all('sort=created&order=asc')).toReversed());
    expect((await all('sort=created')).toSorted()).toEqual(titles.toSorted());
  });
});

describe('saving', () => {
  test('simultaneous saves all arrive, each with its own number', async () => {
    const id = await make('Busy', 'start');
    await share(database, id, friend, 'editor');
    const base = await openState(database, id);
    const saves = Array.from({ length: 12 }, (_, index) => (index % 2 ? owner : friend)
      .call<{ seq: number }>(syncRoute.POST, 'POST', { params: { id }, json: { clientId: index, update: editAdding(base, `line ${index}`) } }));
    const replies = await Promise.all(saves);
    expect(replies.map((reply) => reply.body.seq).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
    const text = await textOf(id);
    for (let index = 0; index < 12; index += 1) expect(text).toContain(`line ${index}`);
  });

  test('a repeated or late save changes nothing', async () => {
    const id = await make('Steady', 'start');
    const opened = await openState(database, id);
    const first = editAdding(opened, 'once');
    const send = (update: string) => owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update } });
    await send(first);
    await send(editAdding(opened, 'second'));
    const before = await textOf(id);
    await send(first);
    expect(await textOf(id)).toBe(before);
    expect(before.match(/once/g)).toHaveLength(1);
  });

  test('the edit log is folded, and the text stays the same', async () => {
    const id = await make('Long session', 'start');
    for (let index = 0; index < 60; index += 1) {
      await owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update: editAdding(await openState(database, id), `edit ${index}`) } });
    }
    const [row] = await database.select().from(documents).where(eq(documents.id, id));
    expect(row).toMatchObject({ seq: 60, snapshotSeq: 50 });
    expect((await textOf(id)).split('\n')).toHaveLength(61);
  });

  test('the text before a new round of editing is kept as a version', async () => {
    const id = await make('Kept', 'start');
    const opened = await openState(database, id);
    const send = (text: string) => owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update: editAdding(opened, text) } });
    await send('morning');
    await database.update(documents).set({ checkpointAt: new Date(Date.now() - 11 * 60 * 1000) }).where(eq(documents.id, id));
    await send('afternoon');
    const versions = await database.select().from(documentVersions).where(eq(documentVersions.documentId, id));
    expect(versions).toHaveLength(1);
    expect(plainTextOf(versions[0]!.content)).toBe('start\nmorning');
  });

  test('damaged and oversized edits are refused and leave no trace', async () => {
    const id = await make('Guarded', 'start');
    const garbage = await owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update: Buffer.from('not an edit').toString('base64') } });
    const huge = await owner.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update: Buffer.alloc(1024 * 1024 + 1).toString('base64') } });
    expect([garbage.status, huge.status]).toEqual([422, 413]);
    expect(await database.select().from(documentUpdates).where(eq(documentUpdates.documentId, id))).toHaveLength(0);
  });
});

describe('copying and deleting', () => {
  test('a copy belongs to whoever made it and starts unshared', async () => {
    const id = await make('Original', 'same words');
    await share(database, id, friend, 'viewer');
    const { body } = await friend.call<{ id: string }>(duplicateRoute.POST, 'POST', { params: { id } });
    const copy = (await friend.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id: body.id } })).body;
    expect(copy).toMatchObject({ title: 'Copy of Original', role: 'owner' });
    expect(plainTextOf(copy.content)).toBe('same words');
    expect((await owner.call(documentRoute.GET, 'GET', { params: { id: body.id } })).status).toBe(404);
  });

  test('Trash hides a document from everyone else and restoring brings access back', async () => {
    const id = await make('Back again');
    await share(database, id, friend, 'viewer');
    await owner.call(documentRoute.DELETE, 'DELETE', { params: { id } });
    expect((await friend.call(documentRoute.GET, 'GET', { params: { id } })).status).toBe(404);
    expect((await owner.call(restoreRoute.POST, 'POST', { params: { id } })).status).toBe(204);
    expect((await friend.call(documentRoute.GET, 'GET', { params: { id } })).status).toBe(200);
  });

  test('deleting forever works only from Trash', async () => {
    const id = await make('Gone');
    const forever = () => owner.call(documentRoute.DELETE, 'DELETE', { params: { id }, query: '?permanent=1' });
    expect((await forever()).status).toBe(409);
    await owner.call(documentRoute.DELETE, 'DELETE', { params: { id } });
    expect((await forever()).status).toBe(204);
    expect(await database.select().from(documents).where(eq(documents.id, id))).toHaveLength(0);
  });
});
