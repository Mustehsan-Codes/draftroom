import { and, asc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { z } from 'zod';
import type { CommentThread, createCommentInput, updateCommentInput } from '@/shared/contracts';
import { can } from '@/shared/policy';
import { db } from '../db/client';
import { commentReplies, comments, user } from '../db/schema';
import { authorize } from '../documents/access';
import { touch } from '../documents/store';
import { conflict, forbidden, notFound } from '../http/errors';

const author = { id: user.id, name: user.name, color: user.color };

export async function listComments(callerId: string, documentId: string): Promise<CommentThread[]> {
  await authorize(db(), documentId, callerId, 'comment');
  const resolver = alias(user, 'resolver');
  const [threads, replies] = await Promise.all([
    db()
      .select({ comment: comments, author, resolvedByName: resolver.name })
      .from(comments)
      .innerJoin(user, eq(user.id, comments.authorId))
      .leftJoin(resolver, eq(resolver.id, comments.resolvedBy))
      .where(eq(comments.documentId, documentId))
      .orderBy(asc(comments.createdAt)),
    db()
      .select({ id: commentReplies.id, commentId: commentReplies.commentId, author, body: commentReplies.body, createdAt: commentReplies.createdAt })
      .from(commentReplies)
      .innerJoin(comments, eq(comments.id, commentReplies.commentId))
      .innerJoin(user, eq(user.id, commentReplies.authorId))
      .where(eq(comments.documentId, documentId))
      .orderBy(asc(commentReplies.createdAt)),
  ]);
  return threads.map(({ comment, author: writer, resolvedByName }) => ({
    id: comment.id,
    author: writer,
    body: comment.body,
    anchor: comment.anchor,
    quotedText: comment.quotedText,
    createdAt: comment.createdAt.toISOString(),
    edited: comment.updatedAt > comment.createdAt,
    resolved: comment.resolvedAt && { at: comment.resolvedAt.toISOString(), by: resolvedByName ?? '' },
    replies: replies
      .filter((reply) => reply.commentId === comment.id)
      .map(({ id, author: replier, body, createdAt }) => ({ id, author: replier, body, createdAt: createdAt.toISOString() })),
  }));
}

export async function addComment(callerId: string, documentId: string, input: z.infer<typeof createCommentInput>): Promise<string> {
  await authorize(db(), documentId, callerId, 'comment');
  const now = new Date();
  const [row] = await db()
    .insert(comments)
    .values({ ...input, documentId, authorId: callerId, createdAt: now, updatedAt: now })
    .returning({ id: comments.id });
  await touch(db(), documentId);
  return row!.id;
}

/** Finds a comment and checks the caller may take part in its document's discussion. */
async function openComment(callerId: string, commentId: string) {
  const [comment] = await db().select().from(comments).where(eq(comments.id, commentId));
  if (!comment) throw notFound('Comment');
  const { role } = await authorize(db(), comment.documentId, callerId, 'comment');
  return { comment, role, isAuthor: comment.authorId === callerId };
}

export async function replyToComment(callerId: string, commentId: string, body: string): Promise<string> {
  const { comment } = await openComment(callerId, commentId);
  if (comment.resolvedAt) throw conflict('resolved', 'Reopen this thread to reply.');
  const [row] = await db().insert(commentReplies).values({ commentId, authorId: callerId, body }).returning({ id: commentReplies.id });
  await touch(db(), comment.documentId);
  return row!.id;
}

/** Only the author edits a comment. Resolving is open to editors, the owner and the author. */
export async function updateComment(callerId: string, commentId: string, input: z.infer<typeof updateCommentInput>): Promise<void> {
  const { comment, role, isAuthor } = await openComment(callerId, commentId);
  if ('body' in input) {
    if (!isAuthor) throw forbidden('Only the author can edit a comment.');
    await db().update(comments).set({ body: input.body, updatedAt: new Date() }).where(eq(comments.id, commentId));
  } else {
    if (!isAuthor && !can(role, 'resolveAnyComment')) throw forbidden();
    await db()
      .update(comments)
      .set(input.resolved ? { resolvedAt: new Date(), resolvedBy: callerId } : { resolvedAt: null, resolvedBy: null })
      .where(eq(comments.id, commentId));
  }
  await touch(db(), comment.documentId);
}

export async function deleteComment(callerId: string, commentId: string): Promise<void> {
  const { comment, role, isAuthor } = await openComment(callerId, commentId);
  if (!isAuthor && role !== 'owner') throw forbidden();
  await db().delete(comments).where(and(eq(comments.id, commentId), eq(comments.documentId, comment.documentId)));
  await touch(db(), comment.documentId);
}
