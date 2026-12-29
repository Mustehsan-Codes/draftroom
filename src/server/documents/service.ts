import { and, asc, count, desc, eq, gt, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import * as Y from 'yjs';
import type { z } from 'zod';
import type { DocumentDetail, DocumentPage, DocumentWithContent, listDocumentsInput } from '@/shared/contracts';
import { usualOrder } from '@/shared/lists';
import type { Role } from '@/shared/policy';
import { LIMITS } from '@/shared/product';
import { db } from '../db/client';
import { attachments, documentShares, documents, user } from '../db/schema';
import { conflict, notFound } from '../http/errors';
import { wordsOf } from '../search';
import { authorize } from './access';
import { createDocument, foldDocument, loadDocument, yDocToContent } from './store';

const PREVIEW_LENGTH = 220;

type ListInput = z.infer<typeof listDocumentsInput>;

const sharedWithMe = (userId: string) => and(eq(documentShares.documentId, documents.id), eq(documentShares.userId, userId));

function inView(view: ListInput['view'], userId: string): SQL | undefined {
  const mine = eq(documents.ownerId, userId);
  const shared = isNotNull(documentShares.role);
  switch (view) {
    case 'mine': return and(mine, isNull(documents.deletedAt));
    case 'shared': return and(shared, isNull(documents.deletedAt));
    case 'trash': return and(mine, isNotNull(documents.deletedAt));
    case 'all': return and(or(mine, shared), isNull(documents.deletedAt));
  }
}

/** Documents that tie are ordered by id, so none is repeated or skipped between pages. */
function inOrder({ sort, order = usualOrder(sort) }: ListInput, words: string[]): SQL[] {
  if (sort === 'match') {
    const inTitle = and(...words.map((word) => ilike(documents.title, word))) ?? sql`true`;
    return [desc(inTitle), desc(documents.updatedAt), desc(documents.id)];
  }
  const key = { edited: documents.updatedAt, created: documents.createdAt, title: sql`lower(${documents.title})` }[sort];
  const direction = order === 'asc' ? asc : desc;
  return [direction(key), direction(documents.id)];
}

/** Search and previews read `plain_text`, which trails the edit log slightly. Bring it up to date first. */
async function refreshText(userId: string): Promise<void> {
  const behind = await db()
    .select({ id: documents.id })
    .from(documents)
    .leftJoin(documentShares, sharedWithMe(userId))
    .where(and(inView('all', userId), gt(documents.seq, documents.snapshotSeq)))
    .limit(20);
  await Promise.all(behind.map((row) => foldDocument(db(), row.id)));
}

export async function listDocuments(userId: string, input: ListInput): Promise<DocumentPage> {
  await refreshText(userId);
  const words = wordsOf(input.search).map((word) => `%${word}%`);
  const found = and(inView(input.view, userId), ...words.map((word) => or(ilike(documents.title, word), ilike(documents.plainText, word))));
  const [{ total } = { total: 0 }] = await db().select({ total: count() }).from(documents).leftJoin(documentShares, sharedWithMe(userId)).where(found);
  const page = Math.min(input.page, Math.max(1, Math.ceil(total / input.pageSize)));
  const rows = await db()
    .select({
      id: documents.id,
      title: documents.title,
      preview: sql<string>`left(${documents.plainText}, ${PREVIEW_LENGTH})`,
      owner: { id: user.id, name: user.name, color: user.color },
      shareRole: documentShares.role,
      sharedWith: sql<number>`(select count(*)::int from ${documentShares} as s where s.document_id = ${documents.id})`,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
      deletedAt: documents.deletedAt,
    })
    .from(documents)
    .innerJoin(user, eq(user.id, documents.ownerId))
    .leftJoin(documentShares, sharedWithMe(userId))
    .where(found)
    .orderBy(...inOrder(input, words))
    .limit(input.pageSize)
    .offset((page - 1) * input.pageSize);
  return {
    items: rows.map(({ id, title, preview, owner, sharedWith, shareRole, createdAt, updatedAt, deletedAt }) => ({
      id,
      title,
      preview,
      owner,
      sharedWith,
      role: owner.id === userId ? 'owner' : (shareRole ?? 'viewer'),
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
      deletedAt: deletedAt?.toISOString() ?? null,
    })),
    page,
    total,
  };
}

/** Everything about a document except its text. */
export async function getDocument(userId: string, documentId: string): Promise<DocumentDetail> {
  const { role } = await authorize(db(), documentId, userId, 'view');
  return describe(documentId, role);
}

/** Checks nothing: the caller has authorized the person and passes on the role this returned. */
async function describe(documentId: string, role: Role): Promise<DocumentDetail> {
  const [[row], files] = await Promise.all([
    db()
      .select({
        id: documents.id,
        title: documents.title,
        owner: { id: user.id, name: user.name, color: user.color },
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        lastEditedBy: sql<string | null>`(select u.name from ${user} as u where u.id = ${documents.lastEditedBy})`,
      })
      .from(documents)
      .innerJoin(user, eq(user.id, documents.ownerId))
      .where(eq(documents.id, documentId)),
    db()
      .select({ id: attachments.id, filename: attachments.filename, size: attachments.size, createdAt: attachments.createdAt })
      .from(attachments)
      .where(eq(attachments.documentId, documentId))
      .orderBy(asc(attachments.createdAt)),
  ]);
  if (!row) throw notFound();
  return {
    ...row,
    role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    attachments: files.map((file) => ({ ...file, createdAt: file.createdAt.toISOString() })),
  };
}

/** What the editor starts from: the shared text in its mergeable form, and the number of the last edit in it. */
export async function openDocument(userId: string, documentId: string): Promise<{ document: DocumentDetail; seq: number; update: string }> {
  const { role } = await authorize(db(), documentId, userId, 'view');
  const [document, { doc, seq }] = await Promise.all([describe(documentId, role), loadDocument(db(), documentId)]);
  return { document, seq, update: Buffer.from(Y.encodeStateAsUpdate(doc)).toString('base64') };
}

export async function getDocumentWithContent(userId: string, documentId: string): Promise<DocumentWithContent> {
  const detail = await getDocument(userId, documentId);
  const { doc, seq } = await loadDocument(db(), documentId);
  return { ...detail, seq, content: yDocToContent(doc) };
}

export async function renameDocument(userId: string, documentId: string, title: string): Promise<void> {
  await authorize(db(), documentId, userId, 'rename');
  await db()
    .update(documents)
    .set({ title, updatedAt: new Date(), activity: sql`${documents.activity} + 1` })
    .where(eq(documents.id, documentId));
}

/** Copies the current text into a new document owned by the person copying. Shares, comments and history stay behind. */
export async function duplicateDocument(userId: string, documentId: string): Promise<string> {
  const { title } = await authorize(db(), documentId, userId, 'view');
  const { doc } = await loadDocument(db(), documentId);
  return createDocument(db(), { ownerId: userId, title: `Copy of ${title}`.slice(0, LIMITS.title), content: yDocToContent(doc) });
}

/** Trash hides a document from everyone but its owner. Shares are kept, so restoring brings back access too. */
export async function trashDocument(userId: string, documentId: string): Promise<void> {
  await authorize(db(), documentId, userId, 'delete');
  await db().update(documents).set({ deletedAt: new Date() }).where(eq(documents.id, documentId));
}

export async function restoreDocument(userId: string, documentId: string): Promise<void> {
  await authorize(db(), documentId, userId, 'delete', { trashed: true });
  await db().update(documents).set({ deletedAt: null }).where(eq(documents.id, documentId));
}

export async function deleteDocumentForever(userId: string, documentId: string): Promise<void> {
  const { deletedAt } = await authorize(db(), documentId, userId, 'delete', { trashed: true });
  if (!deletedAt) throw conflict('not_in_trash', 'Move the document to Trash first.');
  await db().delete(documents).where(eq(documents.id, documentId));
}
