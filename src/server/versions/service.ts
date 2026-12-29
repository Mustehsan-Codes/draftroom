import { initProseMirrorDoc, updateYFragment } from '@tiptap/y-tiptap';
import { and, desc, eq } from 'drizzle-orm';
import type { VersionDetail, VersionSummary } from '@/shared/contracts';
import { documentSchema, TEXT_FIELD } from '@/shared/editor-schema';
import { db, type Database } from '../db/client';
import { documentVersions, user } from '../db/schema';
import { authorize } from '../documents/access';
import { editOnServer, insertVersion, lock } from '../documents/store';
import { notFound } from '../http/errors';

const summary = {
  number: documentVersions.number,
  kind: documentVersions.kind,
  label: documentVersions.label,
  restoredFrom: documentVersions.restoredFrom,
  title: documentVersions.title,
  author: { id: user.id, name: user.name, color: user.color },
  createdAt: documentVersions.createdAt,
};

export async function listVersions(callerId: string, documentId: string): Promise<VersionSummary[]> {
  await authorize(db(), documentId, callerId, 'viewHistory');
  const rows = await db()
    .select(summary)
    .from(documentVersions)
    .innerJoin(user, eq(user.id, documentVersions.authorId))
    .where(eq(documentVersions.documentId, documentId))
    .orderBy(desc(documentVersions.number))
    .limit(200);
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

async function findVersion(database: Database, documentId: string, number: number): Promise<VersionDetail> {
  const [row] = await database
    .select({ ...summary, content: documentVersions.content })
    .from(documentVersions)
    .innerJoin(user, eq(user.id, documentVersions.authorId))
    .where(and(eq(documentVersions.documentId, documentId), eq(documentVersions.number, number)));
  if (!row) throw notFound('Version');
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export async function getVersion(callerId: string, documentId: string, number: number): Promise<VersionDetail> {
  await authorize(db(), documentId, callerId, 'viewHistory');
  return findVersion(db(), documentId, number);
}

export async function saveVersion(callerId: string, documentId: string, label?: string): Promise<number> {
  return db().transaction(async (tx) => {
    await authorize(tx, documentId, callerId, 'viewHistory');
    await lock(tx, documentId);
    return insertVersion(tx, documentId, { authorId: callerId, kind: 'manual', label: label || null });
  });
}

/**
 * Brings back an earlier text as an ordinary edit, so open editors receive it and nothing is lost: what was there
 * before is kept as a version, and the restored text becomes the newest one.
 */
export async function restoreVersion(callerId: string, documentId: string, number: number): Promise<number> {
  return db().transaction(async (tx) => {
    await authorize(tx, documentId, callerId, 'restoreVersion');
    const { seq, checkpointSeq } = await lock(tx, documentId);
    const version = await findVersion(tx, documentId, number);
    if (seq > checkpointSeq) await insertVersion(tx, documentId, { authorId: callerId, kind: 'auto' });
    await editOnServer(tx, documentId, callerId, (doc) => {
      const type = doc.getXmlFragment(TEXT_FIELD);
      updateYFragment(doc, type, documentSchema.nodeFromJSON(version.content), initProseMirrorDoc(type, documentSchema).meta);
    });
    return insertVersion(tx, documentId, { authorId: callerId, kind: 'restored', restoredFrom: number });
  });
}
