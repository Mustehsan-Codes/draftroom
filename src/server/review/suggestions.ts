import { Transform } from '@tiptap/pm/transform';
import { initProseMirrorDoc, updateYFragment } from '@tiptap/y-tiptap';
import { desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type * as Y from 'yjs';
import type { z } from 'zod';
import { locate, type Anchor } from '@/shared/anchors';
import type { createSuggestionInput, Suggestion } from '@/shared/contracts';
import { documentSchema, TEXT_FIELD } from '@/shared/editor-schema';
import { can } from '@/shared/policy';
import { db } from '../db/client';
import { suggestions, user } from '../db/schema';
import { authorize } from '../documents/access';
import { editOnServer, touch } from '../documents/store';
import { conflict, forbidden, notFound } from '../http/errors';

export async function listSuggestions(callerId: string, documentId: string): Promise<Suggestion[]> {
  await authorize(db(), documentId, callerId, 'comment');
  const decider = alias(user, 'decider');
  const rows = await db()
    .select({ suggestion: suggestions, author: { id: user.id, name: user.name, color: user.color }, decidedByName: decider.name })
    .from(suggestions)
    .innerJoin(user, eq(user.id, suggestions.authorId))
    .leftJoin(decider, eq(decider.id, suggestions.decidedBy))
    .where(eq(suggestions.documentId, documentId))
    .orderBy(desc(suggestions.createdAt))
    .limit(200);
  return rows.map(({ suggestion, author, decidedByName }) => ({
    id: suggestion.id,
    author,
    anchor: suggestion.anchor,
    originalText: suggestion.originalText,
    suggestedText: suggestion.suggestedText,
    status: suggestion.status,
    createdAt: suggestion.createdAt.toISOString(),
    decided: suggestion.decidedAt && { at: suggestion.decidedAt.toISOString(), by: decidedByName ?? '' },
  }));
}

export async function addSuggestion(callerId: string, documentId: string, input: z.infer<typeof createSuggestionInput>): Promise<string> {
  await authorize(db(), documentId, callerId, 'comment');
  const [row] = await db().insert(suggestions).values({ ...input, documentId, authorId: callerId }).returning({ id: suggestions.id });
  await touch(db(), documentId);
  return row!.id;
}

/** Swaps the suggested words in, keeping their formatting. Refuses if the original words are no longer there. */
function applySuggestion(doc: Y.Doc, { anchor, originalText, suggestedText }: { anchor: Anchor; originalText: string; suggestedText: string }): void {
  const type = doc.getXmlFragment(TEXT_FIELD);
  const { doc: root, meta } = initProseMirrorDoc(type, documentSchema);
  const from = locate({ doc, type, mapping: meta.mapping }, anchor.from);
  const to = (from ?? 0) + originalText.length;
  if (from === null || to > root.content.size || root.textBetween(from, to, '\n', '\n') !== originalText) {
    throw conflict('text_changed', 'This text has changed since the suggestion was made.');
  }
  const change = new Transform(root);
  if (suggestedText) change.replaceWith(from, to, documentSchema.text(suggestedText, root.nodeAt(from)?.marks));
  else change.delete(from, to);
  updateYFragment(doc, type, change.doc, meta);
}

export async function decideSuggestion(callerId: string, suggestionId: string, decision: 'accepted' | 'rejected'): Promise<void> {
  await db().transaction(async (tx) => {
    // Locked, so two people deciding at once can't both succeed.
    const [suggestion] = await tx.select().from(suggestions).where(eq(suggestions.id, suggestionId)).for('update');
    if (!suggestion) throw notFound('Suggestion');
    const { role } = await authorize(tx, suggestion.documentId, callerId, 'comment');
    const withdrawing = decision === 'rejected' && suggestion.authorId === callerId;
    if (!withdrawing && !can(role, 'decideSuggestion')) throw forbidden();
    if (suggestion.status !== 'pending') throw conflict('already_decided', 'Someone has already decided this suggestion.');
    if (decision === 'accepted') await editOnServer(tx, suggestion.documentId, callerId, (doc) => applySuggestion(doc, suggestion));
    await tx
      .update(suggestions)
      .set({ status: decision, decidedBy: callerId, decidedAt: new Date() })
      .where(eq(suggestions.id, suggestionId));
    await touch(tx, suggestion.documentId);
  });
}
