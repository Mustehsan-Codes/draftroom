import { and, eq } from 'drizzle-orm';
import { can, type Action, type Role } from '@/shared/policy';
import type { Database } from '../db/client';
import { documentShares, documents } from '../db/schema';
import { forbidden, notFound } from '../http/errors';

export interface Access {
  role: Role;
  ownerId: string;
  title: string;
  seq: number;
  activity: number;
  deletedAt: Date | null;
}

/** The person's current role on a document, or null when they have none. */
export async function findAccess(database: Database, documentId: string, userId: string): Promise<Access | null> {
  const [row] = await database
    .select({
      ownerId: documents.ownerId,
      title: documents.title,
      seq: documents.seq,
      activity: documents.activity,
      deletedAt: documents.deletedAt,
      shareRole: documentShares.role,
    })
    .from(documents)
    .leftJoin(documentShares, and(eq(documentShares.documentId, documents.id), eq(documentShares.userId, userId)))
    .where(eq(documents.id, documentId));
  if (!row) return null;
  const { shareRole, ...document } = row;
  const role = document.ownerId === userId ? 'owner' : shareRole;
  return role ? { ...document, role } : null;
}

/**
 * Every protected operation starts here. No access answers 404, so an outsider can't learn that a document exists;
 * a role that is too low answers 403.
 */
export async function authorize(
  database: Database, documentId: string, userId: string, action: Action, { trashed = false } = {},
): Promise<Access> {
  const access = await findAccess(database, documentId, userId);
  if (!access || (access.deletedAt !== null && !(trashed && access.role === 'owner'))) throw notFound();
  if (!can(access.role, action)) throw forbidden();
  return access;
}
