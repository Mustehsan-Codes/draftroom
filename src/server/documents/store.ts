import type { JSONContent } from '@tiptap/core';
import { prosemirrorJSONToYDoc, yDocToProsemirrorJSON } from '@tiptap/y-tiptap';
import { and, asc, eq, gt, isNull, lte, max, sql } from 'drizzle-orm';
import * as Y from 'yjs';
import { documentSchema, EMPTY_DOCUMENT, plainTextOf, TEXT_FIELD } from '@/shared/editor-schema';
import { addTextSlots } from '@/shared/text-slots';
import type { Database } from '../db/client';
import { documentUpdates, documentVersions, documents } from '../db/schema';
import { notFound } from '../http/errors';

/*
 * The text of a document is its `snapshot` plus every row of the edit log after `snapshot_seq`.
 *
 * Saving only ever adds a row: raising `seq` locks the document row, so simultaneous saves queue for a moment and
 * their numbers become visible in order. Nothing is read and written back, so no save can overwrite another.
 */

const FOLD_AFTER = 50;
/** Recent edits kept after folding, so a browser that lost its connection can catch up cheaply. */
const KEEP_FOR_CATCH_UP = 200;
const CHECKPOINT_AFTER_MS = 10 * 60 * 1000;

type VersionKind = (typeof documentVersions.$inferInsert)['kind'];

export function contentToYDoc(content: JSONContent): Y.Doc {
  const doc = prosemirrorJSONToYDoc(documentSchema, content, TEXT_FIELD);
  addTextSlots(doc.getXmlFragment(TEXT_FIELD));
  return doc;
}

export const yDocToContent = (doc: Y.Doc): JSONContent => yDocToProsemirrorJSON(doc, TEXT_FIELD) as JSONContent;

export async function createDocument(
  database: Database, input: { ownerId: string; title: string; content?: JSONContent },
): Promise<string> {
  const content = input.content ?? EMPTY_DOCUMENT;
  const now = new Date();
  const [row] = await database
    .insert(documents)
    .values({
      ownerId: input.ownerId,
      title: input.title,
      snapshot: Y.encodeStateAsUpdate(contentToYDoc(content)),
      plainText: plainTextOf(content),
      lastEditedBy: input.ownerId,
      checkpointAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: documents.id });
  if (!row) throw new Error('The document was not created.');
  return row.id;
}

/** Holds the document until the transaction ends, so numbers are handed out one at a time. */
export async function lock(tx: Database, documentId: string) {
  const [row] = await tx
    .select({ seq: documents.seq, title: documents.title, checkpointSeq: documents.checkpointSeq, checkpointAt: documents.checkpointAt })
    .from(documents)
    .where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
    .for('no key update');
  if (!row) throw notFound();
  return row;
}

/** Builds the current text. Everything that needs it calls this. */
export async function loadDocument(database: Database, documentId: string): Promise<{ doc: Y.Doc; seq: number }> {
  const [row] = await database
    .select({ snapshot: documents.snapshot, snapshotSeq: documents.snapshotSeq })
    .from(documents)
    .where(eq(documents.id, documentId));
  if (!row) throw notFound();
  const log = await database
    .select({ seq: documentUpdates.seq, data: documentUpdates.data })
    .from(documentUpdates)
    .where(and(eq(documentUpdates.documentId, documentId), gt(documentUpdates.seq, row.snapshotSeq)))
    .orderBy(asc(documentUpdates.seq));
  const doc = new Y.Doc();
  doc.transact(() => {
    Y.applyUpdate(doc, row.snapshot);
    for (const update of log) Y.applyUpdate(doc, update.data);
  });
  return { doc, seq: log.at(-1)?.seq ?? row.snapshotSeq };
}

/** Folds the edit log into the snapshot and refreshes the searchable text. The caller holds the row lock. */
async function fold(tx: Database, documentId: string): Promise<void> {
  const { doc, seq } = await loadDocument(tx, documentId);
  await tx
    .update(documents)
    .set({ snapshot: Y.encodeStateAsUpdate(doc), snapshotSeq: seq, plainText: plainTextOf(yDocToContent(doc)) })
    .where(eq(documents.id, documentId));
  await tx
    .delete(documentUpdates)
    .where(and(eq(documentUpdates.documentId, documentId), lte(documentUpdates.seq, seq - KEEP_FOR_CATCH_UP)));
}

export async function foldDocument(database: Database, documentId: string): Promise<void> {
  await database.transaction(async (tx) => {
    await lock(tx, documentId);
    await fold(tx, documentId);
  });
}

/** Records the current text as a version. The caller holds the row lock, which also keeps numbers unique. */
export async function insertVersion(
  tx: Database, documentId: string,
  input: { authorId: string; kind: VersionKind; label?: string | null; restoredFrom?: number },
): Promise<number> {
  const { doc, seq } = await loadDocument(tx, documentId);
  const [last] = await tx
    .select({ number: max(documentVersions.number) })
    .from(documentVersions)
    .where(eq(documentVersions.documentId, documentId));
  const number = (last?.number ?? 0) + 1;
  const [current] = await tx.select({ title: documents.title }).from(documents).where(eq(documents.id, documentId));
  if (!current) throw notFound();
  await tx.insert(documentVersions).values({ ...input, documentId, number, title: current.title, content: yDocToContent(doc) });
  await tx
    .update(documents)
    .set({ checkpointSeq: seq, checkpointAt: new Date(), activity: sql`${documents.activity} + 1` })
    .where(eq(documents.id, documentId));
  return number;
}

/** Adds one edit to the log. Run it inside a transaction. */
export async function appendUpdate(
  tx: Database, documentId: string, authorId: string, data: Uint8Array,
): Promise<{ seq: number; savedAt: Date }> {
  const before = await lock(tx, documentId);
  const savedAt = new Date();
  // Keep what was there before a new round of editing, so there is always something to go back to.
  const unsavedEdits = before.seq > before.checkpointSeq;
  if (unsavedEdits && savedAt.getTime() - before.checkpointAt.getTime() >= CHECKPOINT_AFTER_MS) {
    await insertVersion(tx, documentId, { authorId, kind: 'auto' });
  }
  const seq = before.seq + 1;
  await tx.insert(documentUpdates).values({ documentId, seq, authorId, data });
  const [row] = await tx
    .update(documents)
    .set({ seq, updatedAt: savedAt, lastEditedBy: authorId })
    .where(eq(documents.id, documentId))
    .returning({ snapshotSeq: documents.snapshotSeq });
  if (row && seq - row.snapshotSeq >= FOLD_AFTER) await fold(tx, documentId);
  return { seq, savedAt };
}

/** Changes the text on the server (restoring, accepting a suggestion) as an ordinary edit that open editors receive. */
export async function editOnServer(
  tx: Database, documentId: string, authorId: string, change: (doc: Y.Doc) => void,
): Promise<{ seq: number; savedAt: Date }> {
  await lock(tx, documentId);
  const { doc } = await loadDocument(tx, documentId);
  const before = Y.encodeStateVector(doc);
  doc.transact(() => {
    change(doc);
    addTextSlots(doc.getXmlFragment(TEXT_FIELD));
  });
  return appendUpdate(tx, documentId, authorId, Y.encodeStateAsUpdate(doc, before));
}

/** Tells open editors that something other than the text changed. */
export async function touch(database: Database, documentId: string): Promise<void> {
  await database.update(documents).set({ activity: sql`${documents.activity} + 1` }).where(eq(documents.id, documentId));
}

/** Edits after `since`, merged into one update. Falls back to the whole document when older edits were folded away. */
export async function updatesSince(database: Database, documentId: string, since: number): Promise<{ update: Uint8Array; seq: number }> {
  const log = await database
    .select({ seq: documentUpdates.seq, data: documentUpdates.data })
    .from(documentUpdates)
    .where(and(eq(documentUpdates.documentId, documentId), gt(documentUpdates.seq, since)))
    .orderBy(asc(documentUpdates.seq));
  const first = log[0];
  const last = log.at(-1);
  if (first && last && first.seq === since + 1) return { update: Y.mergeUpdates(log.map((row) => row.data)), seq: last.seq };
  const { doc, seq } = await loadDocument(database, documentId);
  return { update: Y.encodeStateAsUpdate(doc), seq };
}
