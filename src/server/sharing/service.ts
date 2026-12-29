import { and, asc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import type { ShareRole } from '@/shared/policy';
import { db } from '../db/client';
import { documentShares, documents, user } from '../db/schema';
import { conflict, forbidden, notFound } from '../http/errors';
import { authorize } from '../documents/access';
import { touch } from '../documents/store';

const personColumns = { id: user.id, name: user.name, email: user.email, color: user.color };

/**
 * Finds people to share with. Anyone can register, so the directory isn't open: results are the demo accounts,
 * people the caller already shares a document with, or an exact email address.
 */
export async function searchPeople(callerId: string, query: string): Promise<PersonWithEmail[]> {
  const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
  const alreadyConnected = sql`exists (
    select 1 from ${documents} as d join ${documentShares} as s on s.document_id = d.id
    where (d.owner_id = ${callerId} and s.user_id = ${user.id}) or (d.owner_id = ${user.id} and s.user_id = ${callerId})
  )`;
  return db()
    .select(personColumns)
    .from(user)
    .where(and(
      ne(user.id, callerId),
      or(
        eq(user.email, query.toLowerCase()),
        and(or(ilike(user.name, pattern), ilike(user.email, pattern)), or(eq(user.isDemo, true), alreadyConnected)),
      ),
    ))
    .orderBy(asc(user.name))
    .limit(8);
}

export async function listCollaborators(callerId: string, documentId: string): Promise<Collaborators> {
  const { ownerId } = await authorize(db(), documentId, callerId, 'view');
  const [[owner], people] = await Promise.all([
    db().select(personColumns).from(user).where(eq(user.id, ownerId)),
    db()
      .select({ ...personColumns, role: documentShares.role })
      .from(documentShares)
      .innerJoin(user, eq(user.id, documentShares.userId))
      .where(eq(documentShares.documentId, documentId))
      .orderBy(asc(user.name)),
  ]);
  if (!owner) throw notFound();
  return { owner, people };
}

export async function shareDocument(callerId: string, documentId: string, personId: string, role: ShareRole): Promise<void> {
  const { ownerId } = await authorize(db(), documentId, callerId, 'manageAccess');
  if (personId === ownerId) throw conflict('is_owner', 'The owner already has full access.');
  const [person] = await db().select({ id: user.id }).from(user).where(eq(user.id, personId));
  if (!person) throw notFound('Person');
  const [added] = await db()
    .insert(documentShares)
    .values({ documentId, userId: personId, role })
    .onConflictDoNothing()
    .returning({ userId: documentShares.userId });
  if (!added) throw conflict('already_shared', 'This person already has access. Change their role instead.');
  await touch(db(), documentId);
}

const share = (documentId: string, personId: string) =>
  and(eq(documentShares.documentId, documentId), eq(documentShares.userId, personId));

export async function changeRole(callerId: string, documentId: string, personId: string, role: ShareRole): Promise<void> {
  await authorize(db(), documentId, callerId, 'manageAccess');
  const [changed] = await db()
    .update(documentShares)
    .set({ role, updatedAt: new Date() })
    .where(share(documentId, personId))
    .returning({ userId: documentShares.userId });
  if (!changed) throw notFound('Person');
  await touch(db(), documentId);
}

/** The owner can remove anyone. Everyone else can only remove themselves. */
export async function removeAccess(callerId: string, documentId: string, personId: string): Promise<void> {
  const { role } = await authorize(db(), documentId, callerId, 'view');
  if (role !== 'owner' && callerId !== personId) throw forbidden();
  const [removed] = await db().delete(documentShares).where(share(documentId, personId)).returning({ userId: documentShares.userId });
  if (!removed) throw notFound('Person');
  await touch(db(), documentId);
}
