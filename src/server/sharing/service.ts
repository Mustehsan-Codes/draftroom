import { and, asc, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import type { Collaborators, PersonWithEmail } from '@/shared/contracts';
import type { ShareRole } from '@/shared/policy';
import { db } from '../db/client';
import { documentShares, documents, user } from '../db/schema';
import { conflict, forbidden, notFound } from '../http/errors';
import { authorize } from '../documents/access';
import { touch } from '../documents/store';
import { wordsOf } from '../search';

const personColumns = { id: user.id, name: user.name, email: user.email, color: user.color, isDemo: user.isDemo };

/**
 * Anyone can register, so finding someone or sharing with them must not reveal their address. Enough is left
 * to tell two people with the same name apart.
 */
function shortAddress(email: string): string {
  const [name = '', domain] = email.split('@');
  return `${name.slice(0, name.length > 4 ? 2 : 1)}•••${name.length > 4 ? name.slice(-1) : ''}@${domain}`;
}

type FoundPerson = PersonWithEmail & { isDemo: boolean };
/** `known` is an address the reader has already shown to know. */
const shownTo = (known: string, { isDemo, ...person }: FoundPerson): PersonWithEmail =>
  ({ ...person, email: isDemo || person.email === known ? person.email : shortAddress(person.email) });

/**
 * Finds people to share with: by the words of their name in any order, or by their whole email address. Part of an
 * address finds demo accounts only; otherwise someone could guess an address letter by letter. Without a query, the
 * result is people the caller already shares a document with, and the demo accounts.
 */
export async function searchPeople(callerId: string, query: string): Promise<PersonWithEmail[]> {
  const address = query.toLowerCase();
  const alreadyConnected = sql`exists (
    select 1 from ${documents} as d join ${documentShares} as s on s.document_id = d.id
    where (d.owner_id = ${callerId} and s.user_id = ${user.id}) or (d.owner_id = ${user.id} and s.user_id = ${callerId})
  )`;
  const matches = wordsOf(query).map((word) => or(
    ilike(sql`' ' || ${user.name}`, `% ${word}%`),
    and(eq(user.isDemo, true), ilike(user.email, `${word}%`)),
  ));
  const people = await db()
    .select(personColumns)
    .from(user)
    .where(and(ne(user.id, callerId), query ? or(eq(user.email, address), and(...matches)) : or(alreadyConnected, eq(user.isDemo, true))))
    .orderBy(desc(alreadyConnected), desc(user.isDemo), asc(user.name))
    .limit(8);
  return people.map((person) => shownTo(address, person));
}

export async function listCollaborators(callerId: string, documentId: string): Promise<Collaborators> {
  const { ownerId } = await authorize(db(), documentId, callerId, 'view');
  const [[owner], people, [caller]] = await Promise.all([
    db().select(personColumns).from(user).where(eq(user.id, ownerId)),
    db()
      .select({ ...personColumns, role: documentShares.role })
      .from(documentShares)
      .innerJoin(user, eq(user.id, documentShares.userId))
      .where(eq(documentShares.documentId, documentId))
      .orderBy(asc(user.name)),
    db().select({ email: user.email }).from(user).where(eq(user.id, callerId)),
  ]);
  if (!owner || !caller) throw notFound();
  return { owner: shownTo(caller.email, owner), people: people.map(({ role, ...person }) => ({ ...shownTo(caller.email, person), role })) };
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
