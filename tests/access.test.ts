import { beforeAll, describe, expect, test } from 'vitest';
import * as commentRoute from '@/app/api/comments/[commentId]/route';
import * as repliesRoute from '@/app/api/comments/[commentId]/replies/route';
import * as attachmentRoute from '@/app/api/documents/[id]/attachments/[attachmentId]/route';
import * as attachmentsRoute from '@/app/api/documents/[id]/attachments/route';
import * as commentsRoute from '@/app/api/documents/[id]/comments/route';
import * as duplicateRoute from '@/app/api/documents/[id]/duplicate/route';
import * as exportRoute from '@/app/api/documents/[id]/export/route';
import * as restoreRoute from '@/app/api/documents/[id]/restore/route';
import * as documentRoute from '@/app/api/documents/[id]/route';
import * as shareRoute from '@/app/api/documents/[id]/shares/[person]/route';
import * as sharesRoute from '@/app/api/documents/[id]/shares/route';
import * as streamRoute from '@/app/api/documents/[id]/stream/route';
import * as suggestionsRoute from '@/app/api/documents/[id]/suggestions/route';
import * as syncRoute from '@/app/api/documents/[id]/sync/route';
import * as restoreVersionRoute from '@/app/api/documents/[id]/versions/[number]/restore/route';
import * as versionRoute from '@/app/api/documents/[id]/versions/[number]/route';
import * as versionsRoute from '@/app/api/documents/[id]/versions/route';
import * as suggestionRoute from '@/app/api/suggestions/[suggestionId]/route';
import * as usersRoute from '@/app/api/users/route';
import type { Database } from '@/server/db/client';
import { attachments, comments, suggestions } from '@/server/db/schema';
import { createDocument, insertVersion } from '@/server/documents/store';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import type { Role } from '@/shared/policy';
import { editAdding, newUser, share, startDatabase, textContent, TestUser, type Handler } from './harness';

type Who = Role | 'stranger';

/** One valid edit, to test who may send it. */
const EDIT = editAdding(new Uint8Array([0, 0]), 'x');

let database: Database;
const people = {} as Record<Who, TestUser>;

beforeAll(async () => {
  database = await startDatabase();
  for (const who of ['owner', 'editor', 'commenter', 'viewer', 'stranger'] as const) people[who] = await newUser(who);
});

/** A document with one of everything, so each check starts from a clean state. */
async function setUp() {
  const id = await createDocument(database, { ownerId: people.owner.id, title: 'Shared', content: textContent('start') });
  for (const role of ['editor', 'commenter', 'viewer'] as const) await share(database, id, people[role], role);
  const [comment] = await database.insert(comments).values({ documentId: id, authorId: people.owner.id, body: 'First' }).returning();
  const [suggestion] = await database.insert(suggestions)
    .values({ documentId: id, authorId: people.owner.id, anchor: { from: {}, to: {} }, originalText: 'a', suggestedText: 'b' }).returning();
  const [file] = await database.insert(attachments)
    .values({ documentId: id, uploadedBy: people.owner.id, filename: 'a.txt', mimeType: 'text/plain', size: 1, data: new Uint8Array([65]), createdAt: new Date(0) }).returning();
  await insertVersion(database, id, { authorId: people.owner.id, kind: 'manual' });
  return { id, commentId: comment!.id, suggestionId: suggestion!.id, attachmentId: file!.id };
}

type Setup = Awaited<ReturnType<typeof setUp>>;

interface Operation {
  name: string;
  handler: Handler;
  method: string;
  params: (setup: Setup) => Record<string, string>;
  json?: unknown;
  file?: string;
  query?: string;
  allowed: Role[];
}

const byDocument = ({ id }: Setup) => ({ id });
const everyone: Role[] = ['owner', 'editor', 'commenter', 'viewer'];
const reviewers: Role[] = ['owner', 'editor', 'commenter'];

const OPERATIONS: Operation[] = [
  { name: 'read', handler: documentRoute.GET, method: 'GET', params: byDocument, allowed: everyone },
  { name: 'rename', handler: documentRoute.PATCH, method: 'PATCH', params: byDocument, json: { title: 'New' }, allowed: ['owner'] },
  { name: 'move to Trash', handler: documentRoute.DELETE, method: 'DELETE', params: byDocument, allowed: ['owner'] },
  { name: 'copy', handler: duplicateRoute.POST, method: 'POST', params: byDocument, allowed: everyone },
  { name: 'restore from Trash', handler: restoreRoute.POST, method: 'POST', params: byDocument, allowed: ['owner'] },
  { name: 'edit', handler: syncRoute.POST, method: 'POST', params: byDocument, json: { clientId: 1, update: EDIT }, allowed: ['owner', 'editor'] },
  { name: 'share a cursor', handler: syncRoute.POST, method: 'POST', params: byDocument, json: { clientId: 2, presence: null }, allowed: everyone },
  { name: 'export', handler: exportRoute.GET, method: 'GET', params: byDocument, query: '?format=markdown', allowed: everyone },
  { name: 'download the original file', handler: attachmentRoute.GET, method: 'GET', params: ({ id, attachmentId }) => ({ id, attachmentId }), allowed: everyone },
  { name: 'insert a file', handler: attachmentsRoute.POST, method: 'POST', params: byDocument, file: 'notes.txt', allowed: ['owner', 'editor'] },
  { name: 'see who has access', handler: sharesRoute.GET, method: 'GET', params: byDocument, allowed: everyone },
  { name: 'add someone', handler: sharesRoute.POST, method: 'POST', params: byDocument, json: { userId: 'STRANGER', role: 'viewer' }, allowed: ['owner'] },
  { name: 'change a role', handler: shareRoute.PATCH, method: 'PATCH', params: ({ id }) => ({ id, person: 'VIEWER' }), json: { role: 'editor' }, allowed: ['owner'] },
  { name: 'remove someone else', handler: shareRoute.DELETE, method: 'DELETE', params: ({ id }) => ({ id, person: 'TARGET' }), allowed: ['owner'] },
  { name: 'read comments', handler: commentsRoute.GET, method: 'GET', params: byDocument, allowed: reviewers },
  { name: 'comment', handler: commentsRoute.POST, method: 'POST', params: byDocument, json: { body: 'Hello' }, allowed: reviewers },
  { name: 'reply', handler: repliesRoute.POST, method: 'POST', params: ({ commentId }) => ({ commentId }), json: { body: 'Hello' }, allowed: reviewers },
  { name: 'resolve someone’s comment', handler: commentRoute.PATCH, method: 'PATCH', params: ({ commentId }) => ({ commentId }), json: { resolved: true }, allowed: ['owner', 'editor'] },
  { name: 'rewrite the owner’s comment', handler: commentRoute.PATCH, method: 'PATCH', params: ({ commentId }) => ({ commentId }), json: { body: 'Changed' }, allowed: ['owner'] },
  { name: 'delete the owner’s comment', handler: commentRoute.DELETE, method: 'DELETE', params: ({ commentId }) => ({ commentId }), allowed: ['owner'] },
  { name: 'read suggestions', handler: suggestionsRoute.GET, method: 'GET', params: byDocument, allowed: reviewers },
  { name: 'suggest', handler: suggestionsRoute.POST, method: 'POST', params: byDocument, json: { anchor: { from: {}, to: {} }, originalText: 'a', suggestedText: 'b' }, allowed: reviewers },
  { name: 'reject someone’s suggestion', handler: suggestionRoute.PATCH, method: 'PATCH', params: ({ suggestionId }) => ({ suggestionId }), json: { decision: 'rejected' }, allowed: ['owner', 'editor'] },
  { name: 'see history', handler: versionsRoute.GET, method: 'GET', params: byDocument, allowed: ['owner', 'editor'] },
  { name: 'open a version', handler: versionRoute.GET, method: 'GET', params: ({ id }) => ({ id, number: '1' }), allowed: ['owner', 'editor'] },
  { name: 'save a version', handler: versionsRoute.POST, method: 'POST', params: byDocument, json: {}, allowed: ['owner', 'editor'] },
  { name: 'restore a version', handler: restoreVersionRoute.POST, method: 'POST', params: ({ id }) => ({ id, number: '1' }), allowed: ['owner'] },
];

describe('every operation, as every kind of person', () => {
  for (const operation of OPERATIONS) {
    test(operation.name, async () => {
      for (const who of [...everyone, 'stranger'] as const) {
        const setup = await setUp();
        // The person acted upon is never the one acting.
        const target = who === 'commenter' ? people.viewer : people.commenter;
        const params = Object.fromEntries(Object.entries(operation.params(setup))
          .map(([key, value]) => [key, value === 'TARGET' ? target.id : value === 'VIEWER' ? people.viewer.id : value]));
        const json = JSON.parse(JSON.stringify(operation.json ?? null).replace('STRANGER', people.stranger.id)) as unknown;
        const form = new FormData();
        if (operation.file) form.set('file', new File(['Hello'], operation.file));
        const response = await people[who].raw(operation.handler, operation.method, {
          params, ...(operation.json !== undefined && { json }), ...(operation.file && { form }), query: operation.query,
        });
        const expected = who === 'stranger' ? 404 : operation.allowed.includes(who) ? 'allowed' : 403;
        expect(response.status < 300 ? 'allowed' : response.status, `${who}: ${operation.name}`).toBe(expected);
      }
    });
  }

  test('live stream', async () => {
    const { id } = await setUp();
    for (const who of [...everyone, 'stranger'] as const) {
      const response = await people[who].raw(streamRoute.GET, 'GET', { params: { id } });
      expect(response.status, who).toBe(who === 'stranger' ? 404 : 200);
      await response.body?.cancel();
    }
  });

  test('nothing works without a session', async () => {
    const { id } = await setUp();
    const visitor = new TestUser('nobody', 'Nobody', '', '');
    for (const operation of OPERATIONS) {
      const response = await visitor.raw(operation.handler, operation.method, { params: { id }, ...(operation.json !== undefined && { json: operation.json }) });
      expect(response.status, operation.name).toBe(401);
    }
  });
});

describe('sharing', () => {
  test('nobody can raise their own role or hand out access', async () => {
    const { id } = await setUp();
    for (const who of ['editor', 'commenter', 'viewer'] as const) {
      const raise = await people[who].call(shareRoute.PATCH, 'PATCH', { params: { id, person: people[who].id }, json: { role: 'editor' } });
      expect(raise.status, who).toBe(403);
    }
  });

  test('"owner" can’t be given away or removed through sharing', async () => {
    const { id } = await setUp();
    const asOwner = await people.owner.call(shareRoute.PATCH, 'PATCH', { params: { id, person: people.editor.id }, json: { role: 'owner' } });
    const addOwner = await people.owner.call(sharesRoute.POST, 'POST', { params: { id }, json: { userId: people.owner.id, role: 'viewer' } });
    const removeOwner = await people.owner.call(shareRoute.DELETE, 'DELETE', { params: { id, person: people.owner.id } });
    expect([asOwner.status, addOwner.status, removeOwner.status]).toEqual([422, 409, 404]);
  });

  test('a new role applies to the very next request, and removal ends access', async () => {
    const { id } = await setUp();
    const edit = () => people.viewer.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 9, update: EDIT } });
    expect((await edit()).status).toBe(403);
    await people.owner.call(shareRoute.PATCH, 'PATCH', { params: { id, person: people.viewer.id }, json: { role: 'editor' } });
    expect((await edit()).status).toBe(200);
    await people.owner.call(shareRoute.DELETE, 'DELETE', { params: { id, person: people.viewer.id } });
    expect((await edit()).status).toBe(404);
  });

  test('someone can remove themselves, and is listed only once', async () => {
    const { id } = await setUp();
    const again = await people.owner.call(sharesRoute.POST, 'POST', { params: { id }, json: { userId: people.viewer.id, role: 'editor' } });
    expect(again.status).toBe(409);
    expect((await people.viewer.call(shareRoute.DELETE, 'DELETE', { params: { id, person: people.viewer.id } })).status).toBe(204);
    const { body } = await people.owner.call<Collaborators>(sharesRoute.GET, 'GET', { params: { id } });
    expect(body.people.map((person) => person.role).sort()).toEqual(['commenter', 'editor']);
  });

  test('people are found by name in any word order, but nobody’s address is given away', async () => {
    const loner = await newUser('Quentin Quiet');
    const search = async (query: string, as = people.stranger) =>
      (await as.call<PersonWithEmail[]>(usersRoute.GET, 'GET', { query: `?query=${encodeURIComponent(query)}` })).body;
    for (const query of ['quen', 'quiet quentin', 'q']) expect((await search(query)).map((person) => person.name)).toEqual(['Quentin Quiet']);
    const [found] = await search('quentin');
    expect(found!.email).toContain('•••');
    expect(found!.email).not.toBe(loner.email);
    // Part of an address finds nobody. Otherwise it could be guessed letter by letter.
    expect(await search(loner.email.slice(0, -1))).toEqual([]);
    expect(await search(loner.email)).toMatchObject([{ name: 'Quentin Quiet', email: loner.email }]);

    // Sharing with someone doesn't reveal it either.
    const { id } = await setUp();
    await people.owner.call(sharesRoute.POST, 'POST', { params: { id }, json: { userId: loner.id, role: 'viewer' } });
    const listed = async (as: TestUser) => (await as.call<Collaborators>(sharesRoute.GET, 'GET', { params: { id } })).body.people.find((person) => person.id === loner.id);
    expect((await listed(people.owner))!.email).toContain('•••');
    expect((await listed(loner))!.email).toBe(loner.email);
    // Without a query, only people who already share a document are suggested.
    expect((await search('', loner)).map((person) => person.name)).toEqual(['owner']);
    expect(await search('', await newUser('New Here'))).toEqual([]);
  });
});

describe('requests from other sites', () => {
  test('changes need our own origin', async () => {
    const { id } = await setUp();
    const rename = (origin: string) => people.owner.call(documentRoute.PATCH, 'PATCH', { params: { id }, json: { title: 'Hijacked' }, headers: { origin } });
    expect((await rename('https://evil.example')).status).toBe(403);
    expect((await rename('')).status).toBe(403);
    expect((await rename('http://localhost:3000')).status).toBe(204);
  });
});
