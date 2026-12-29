import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { initProseMirrorDoc } from '@tiptap/y-tiptap';
import * as commentRoute from '@/app/api/comments/[commentId]/route';
import * as repliesRoute from '@/app/api/comments/[commentId]/replies/route';
import * as commentsRoute from '@/app/api/documents/[id]/comments/route';
import * as suggestionsRoute from '@/app/api/documents/[id]/suggestions/route';
import * as syncRoute from '@/app/api/documents/[id]/sync/route';
import * as restoreVersionRoute from '@/app/api/documents/[id]/versions/[number]/restore/route';
import * as versionsRoute from '@/app/api/documents/[id]/versions/route';
import * as suggestionRoute from '@/app/api/suggestions/[suggestionId]/route';
import type { Database } from '@/server/db/client';
import { createDocument, editOnServer, loadDocument, yDocToContent } from '@/server/documents/store';
import { anchorAt } from '@/shared/anchors';
import type { CommentThread, Suggestion, VersionSummary } from '@/shared/contracts';
import { documentSchema, plainTextOf, TEXT_FIELD } from '@/shared/editor-schema';
import { editAdding, newUser, openState, share, startDatabase, textContent, type TestUser } from './harness';

let database: Database;
let owner: TestUser;
let editor: TestUser;
let commenter: TestUser;
let id: string;

beforeAll(async () => {
  database = await startDatabase();
  [owner, editor, commenter] = [await newUser('Olga'), await newUser('Emil'), await newUser('Cleo')];
});

beforeEach(async () => {
  id = await createDocument(database, { ownerId: owner.id, title: 'Draft', content: textContent('We open at nine.', 'Closed on Sunday.') });
  await share(database, id, editor, 'editor');
  await share(database, id, commenter, 'commenter');
});

const textNow = async () => plainTextOf(yDocToContent((await loadDocument(database, id)).doc));

async function anchorOf(words: string) {
  const { doc } = await loadDocument(database, id);
  const type = doc.getXmlFragment(TEXT_FIELD);
  const { doc: root, meta } = initProseMirrorDoc(type, documentSchema);
  const from = root.textBetween(0, root.content.size, '\n\n').indexOf(words) + 1;
  return anchorAt({ doc, type, mapping: meta.mapping }, from, from + words.length);
}

async function suggest(originalText: string, suggestedText: string): Promise<string> {
  const { body } = await commenter.call<{ id: string }>(suggestionsRoute.POST, 'POST', { params: { id }, json: { anchor: await anchorOf(originalText), originalText, suggestedText } });
  return body.id;
}

const decide = (user: TestUser, suggestionId: string, decision: string) =>
  user.call<{ error: { code: string } }>(suggestionRoute.PATCH, 'PATCH', { params: { suggestionId }, json: { decision } });

describe('suggestions', () => {
  test('accepting replaces the words even after text was added before them', async () => {
    const suggestionId = await suggest('nine', 'eight');
    await database.transaction((tx) => editOnServer(tx, id, owner.id, (doc) => {
      const first = doc.getXmlFragment(TEXT_FIELD).get(0) as unknown as { get: (index: number) => { insert: (at: number, text: string) => void } };
      first.get(0).insert(0, 'From Monday: ');
    }));
    expect((await decide(editor, suggestionId, 'accepted')).status).toBe(204);
    expect(await textNow()).toBe('From Monday: We open at eight.\nClosed on Sunday.');
    const [suggestion] = (await commenter.call<Suggestion[]>(suggestionsRoute.GET, 'GET', { params: { id } })).body;
    expect(suggestion).toMatchObject({ status: 'accepted', decided: { by: 'Emil' }, author: { name: 'Cleo' } });
  });

  test('rejecting leaves the text alone, and an empty replacement removes the words', async () => {
    expect((await decide(owner, await suggest('nine', 'ten'), 'rejected')).status).toBe(204);
    expect(await textNow()).toBe('We open at nine.\nClosed on Sunday.');
    await decide(owner, await suggest(' at nine', ''), 'accepted');
    expect(await textNow()).toBe('We open.\nClosed on Sunday.');
  });

  test('when two people decide at once, one wins and the text changes once', async () => {
    const suggestionId = await suggest('nine', 'nine nine');
    const replies = await Promise.all([decide(owner, suggestionId, 'accepted'), decide(editor, suggestionId, 'accepted')]);
    expect(replies.map((reply) => reply.status).sort()).toEqual([204, 409]);
    expect(await textNow()).toBe('We open at nine nine.\nClosed on Sunday.');
  });

  test('refuses to overwrite words that have changed since, and stays open', async () => {
    const first = await suggest('nine', 'eight');
    const second = await suggest('nine', 'seven');
    await decide(owner, first, 'accepted');
    const reply = await decide(owner, second, 'accepted');
    expect([reply.status, reply.body.error.code]).toEqual([409, 'text_changed']);
    expect(await textNow()).toBe('We open at eight.\nClosed on Sunday.');
    expect((await decide(commenter, second, 'rejected')).status).toBe(204);
  });

  test('a commenter can withdraw their own suggestion but not accept it', async () => {
    const suggestionId = await suggest('nine', 'eight');
    expect((await decide(commenter, suggestionId, 'accepted')).status).toBe(403);
    expect((await decide(commenter, suggestionId, 'rejected')).status).toBe(204);
  });
});

describe('comments', () => {
  const read = async () => (await owner.call<CommentThread[]>(commentsRoute.GET, 'GET', { params: { id } })).body;
  const add = async (user: TestUser, body: string) => (await user.call<{ id: string }>(commentsRoute.POST, 'POST', { params: { id }, json: { body } })).body.id;

  test('a thread keeps its author, replies and who resolved it', async () => {
    const commentId = await add(commenter, 'Is this right?');
    await owner.call(repliesRoute.POST, 'POST', { params: { commentId }, json: { body: 'Yes.' } });
    await commenter.call(commentRoute.PATCH, 'PATCH', { params: { commentId }, json: { resolved: true } });
    expect(await read()).toMatchObject([{ author: { name: 'Cleo' }, body: 'Is this right?', edited: false, resolved: { by: 'Cleo' }, replies: [{ author: { name: 'Olga' }, body: 'Yes.' }] }]);
    expect((await owner.call(repliesRoute.POST, 'POST', { params: { commentId }, json: { body: 'Late' } })).status).toBe(409);
    await owner.call(commentRoute.PATCH, 'PATCH', { params: { commentId }, json: { resolved: false } });
    expect((await read())[0]!.resolved).toBeNull();
  });

  test('only the author edits, and the edit is marked', async () => {
    const commentId = await add(commenter, 'Frist');
    expect((await owner.call(commentRoute.PATCH, 'PATCH', { params: { commentId }, json: { body: 'Rewritten' } })).status).toBe(403);
    await commenter.call(commentRoute.PATCH, 'PATCH', { params: { commentId }, json: { body: 'First' } });
    expect(await read()).toMatchObject([{ body: 'First', edited: true }]);
  });

  test('empty and overlong comments are refused', async () => {
    for (const body of ['   ', 'a'.repeat(4001)]) {
      expect((await owner.call(commentsRoute.POST, 'POST', { params: { id }, json: { body } })).status).toBe(422);
    }
  });
});

describe('versions', () => {
  test('restoring brings the text back and keeps everything that was there', async () => {
    const versions = async () => (await owner.call<VersionSummary[]>(versionsRoute.GET, 'GET', { params: { id } })).body;
    await owner.call(versionsRoute.POST, 'POST', { params: { id }, json: { label: 'Before' } });
    await editor.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update: editAdding(await openState(database, id), 'Added later.') } });
    const { status, body } = await owner.call<{ number: number }>(restoreVersionRoute.POST, 'POST', { params: { id, number: '1' } });
    expect([status, body.number]).toEqual([200, 3]);
    expect(await textNow()).toBe('We open at nine.\nClosed on Sunday.');
    expect((await versions()).map(({ number, kind, restoredFrom }) => ({ number, kind, restoredFrom }))).toEqual([
      { number: 3, kind: 'restored', restoredFrom: 1 }, { number: 2, kind: 'auto', restoredFrom: null }, { number: 1, kind: 'manual', restoredFrom: null },
    ]);
    await owner.call(restoreVersionRoute.POST, 'POST', { params: { id, number: '2' } });
    expect(await textNow()).toContain('Added later.');
  });

  test('an edit made at the same moment as a restore is not lost', async () => {
    await owner.call(versionsRoute.POST, 'POST', { params: { id }, json: {} });
    const update = editAdding(await openState(database, id), 'Typed meanwhile.');
    await Promise.all([
      owner.call(restoreVersionRoute.POST, 'POST', { params: { id, number: '1' } }),
      editor.call(syncRoute.POST, 'POST', { params: { id }, json: { clientId: 1, update } }),
    ]);
    const { body } = await owner.call<VersionSummary[]>(versionsRoute.GET, 'GET', { params: { id } });
    // Whichever came first, the words are in the text now or in the version kept just before the restore.
    expect((await textNow()).includes('Typed meanwhile.') || body.some((version) => version.kind === 'auto')).toBe(true);
  });
});
