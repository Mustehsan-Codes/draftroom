import type { JSONContent } from '@tiptap/core';
import { initProseMirrorDoc, updateYFragment } from '@tiptap/y-tiptap';
import { hashPassword } from 'better-auth/crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@/server/db/schema';
import { createDocument, editOnServer, insertVersion, loadDocument } from '@/server/documents/store';
import { anchorAt } from '@/shared/anchors';
import { documentSchema, TEXT_FIELD } from '@/shared/editor-schema';
import type { ShareRole } from '@/shared/policy';
import { DEMO_PASSWORD, DEMO_PEOPLE } from '@/shared/product';
import { loadLocalEnv } from './env';
import { BRIEF, BRIEF_FIRST_DRAFT, INTERVIEW_QUESTIONS, RELEASE_CHECKLIST, ROLLOUT_PLAN, WEEKLY_NOTES } from './sample-documents';

/*
 * Creates the demo accounts and their documents. Safe to run on every deployment: it adds only what is missing.
 * With --reset it first deletes everything the demo accounts own, and puts the originals back.
 */

loadLocalEnv();
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL (see .env.example).');
const pool = new Pool({ connectionString, max: 1 });
const db = drizzle(pool, { schema });

const idOf = (email: string) => `demo-${email.split('@')[0]}`;
const [NADIA, TOM, GRACE, LUIS] = DEMO_PEOPLE.map((person) => idOf(person.email)) as [string, string, string, string];
const demoIds = [NADIA, TOM, GRACE, LUIS];
const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

async function addPeople(): Promise<void> {
  const existing = await db.select({ id: schema.user.id }).from(schema.user).where(inArray(schema.user.id, demoIds));
  for (const { name, email, color } of DEMO_PEOPLE) {
    const id = idOf(email);
    if (existing.some((person) => person.id === id)) continue;
    await db.insert(schema.user).values({ id, name, email, color, isDemo: true, emailVerified: true });
    await db.insert(schema.account).values({ id: `${id}-password`, accountId: id, providerId: 'credential', userId: id, password: await hashPassword(DEMO_PASSWORD) });
  }
}

interface Sample {
  ownerId: string;
  title: string;
  content: JSONContent;
  shares: [string, ShareRole][];
  createdHoursAgo: number;
  editedHoursAgo: number;
}

/** Returns null when the owner already has a document with this title, in Trash or not. */
async function addDocument({ ownerId, title, content, shares }: Sample): Promise<string | null> {
  const [existing] = await db.select({ id: schema.documents.id }).from(schema.documents)
    .where(and(eq(schema.documents.ownerId, ownerId), eq(schema.documents.title, title)));
  if (existing) return null;
  const id = await createDocument(db, { ownerId, title, content });
  if (shares.length > 0) await db.insert(schema.documentShares).values(shares.map(([userId, role]) => ({ documentId: id, userId, role })));
  return id;
}

const setDates = (id: string, { createdHoursAgo, editedHoursAgo }: Sample) =>
  db.update(schema.documents).set({ createdAt: ago(createdHoursAgo), updatedAt: ago(editedHoursAgo) }).where(eq(schema.documents.id, id));

/** Finds words in a document and returns the position marker that follows them. */
async function anchorFor(documentId: string, words: string) {
  const { doc } = await loadDocument(db, documentId);
  const type = doc.getXmlFragment(TEXT_FIELD);
  const { doc: root, meta } = initProseMirrorDoc(type, documentSchema);
  let found = -1;
  root.descendants((node, position) => {
    if (found < 0 && node.isTextblock && node.textContent.includes(words)) found = position + 1 + node.textContent.indexOf(words);
    return found < 0;
  });
  if (found < 0) throw new Error(`The sample text no longer contains “${words}”.`);
  return anchorAt({ doc, type, mapping: meta.mapping }, found, found + words.length);
}

async function addReviewedBrief(): Promise<void> {
  const sample: Sample = {
    ownerId: NADIA, title: 'Booking relaunch: project brief', content: BRIEF_FIRST_DRAFT, createdHoursAgo: 190, editedHoursAgo: 3,
    shares: [[TOM, 'editor'], [GRACE, 'commenter'], [LUIS, 'viewer']],
  };
  const id = await addDocument(sample);
  if (!id) return;
  await db.transaction(async (tx) => {
    await insertVersion(tx, id, { authorId: NADIA, kind: 'manual', label: 'First draft' });
    await editOnServer(tx, id, TOM, (doc) => {
      const type = doc.getXmlFragment(TEXT_FIELD);
      updateYFragment(doc, type, documentSchema.nodeFromJSON(BRIEF), initProseMirrorDoc(type, documentSchema).meta);
    });
    await insertVersion(tx, id, { authorId: TOM, kind: 'manual', label: 'After the kickoff call' });
  });
  await db.update(schema.documentVersions).set({ createdAt: ago(188) }).where(and(eq(schema.documentVersions.documentId, id), eq(schema.documentVersions.number, 1)));
  await db.update(schema.documentVersions).set({ createdAt: ago(26) }).where(and(eq(schema.documentVersions.documentId, id), eq(schema.documentVersions.number, 2)));

  const [open] = await db.insert(schema.comments).values({
    documentId: id, authorId: GRACE, anchor: await anchorFor(id, 'text message the day before'), quotedText: 'text message the day before',
    body: 'Can this go out before 6 pm? Patients call the front desk when it arrives late.', createdAt: ago(20), updatedAt: ago(20),
  }).returning({ id: schema.comments.id });
  await db.insert(schema.commentReplies).values({ commentId: open!.id, authorId: TOM, body: 'Yes. I’ll schedule it for 4 pm.', createdAt: ago(18) });
  await db.insert(schema.comments).values({
    documentId: id, authorId: TOM, anchor: await anchorFor(id, 'three clinics'), quotedText: 'three clinics',
    body: 'Is the Eastgate clinic included? It uses a different calendar.', createdAt: ago(25), updatedAt: ago(25), resolvedAt: ago(22), resolvedBy: NADIA,
  });
  await db.insert(schema.suggestions).values({
    documentId: id, authorId: GRACE, anchor: await anchorFor(id, 'in under two minutes'),
    originalText: 'in under two minutes', suggestedText: 'in under a minute, without an account', createdAt: ago(6),
  });
  await setDates(id, sample);
}

const OTHERS: Sample[] = [
  {
    ownerId: NADIA, title: 'Booking relaunch: rollout plan', content: ROLLOUT_PLAN, createdHoursAgo: 70, editedHoursAgo: 5,
    shares: [[TOM, 'editor'], [GRACE, 'commenter'], [LUIS, 'viewer']],
  },
  {
    ownerId: NADIA, title: 'Weekly notes', content: WEEKLY_NOTES, createdHoursAgo: 120, editedHoursAgo: 27,
    shares: [[TOM, 'editor'], [GRACE, 'commenter'], [LUIS, 'viewer']],
  },
  { ownerId: NADIA, title: 'Interview questions for reception staff', content: INTERVIEW_QUESTIONS, createdHoursAgo: 52, editedHoursAgo: 50, shares: [] },
  { ownerId: TOM, title: 'Release checklist', content: RELEASE_CHECKLIST, createdHoursAgo: 75, editedHoursAgo: 8, shares: [[NADIA, 'editor'], [GRACE, 'commenter']] },
];

if (process.argv.includes('--reset')) await db.delete(schema.documents).where(inArray(schema.documents.ownerId, demoIds));
await addPeople();
await addReviewedBrief();
for (const sample of OTHERS) {
  const id = await addDocument(sample);
  if (id) await setDates(id, sample);
}
await pool.end();
console.log('Demo accounts and documents are ready.');
