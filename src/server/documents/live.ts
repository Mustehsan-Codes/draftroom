import { setTimeout as sleep } from 'node:timers/promises';
import { and, asc, eq, gt, lt } from 'drizzle-orm';
import * as Y from 'yjs';
import type { z } from 'zod';
import type { OpenTab, SyncResult, syncInput } from '@/shared/contracts';
import type { Role } from '@/shared/policy';
import { LIMITS } from '@/shared/product';
import type { Caller } from '../auth';
import { db } from '../db/client';
import { presence, user } from '../db/schema';
import { ApiError, forbidden, tooLarge } from '../http/errors';
import { authorize, findAccess } from './access';
import { appendUpdate, updatesSince } from './store';

const CHECK_EVERY_MS = 400;
const PRESENCE_LASTS_MS = 30_000;
const KEEP_ALIVE_MS = 15_000;
/** Vercel ends a request after 300 seconds, so the stream asks the browser to reconnect a little earlier. */
const RENEW_AFTER_MS = 280_000;

function decodeUpdate(encoded: string): Uint8Array {
  const update = new Uint8Array(Buffer.from(encoded, 'base64'));
  if (update.byteLength > LIMITS.updateBytes) throw tooLarge('This change is too large to save at once.');
  try {
    Y.decodeUpdate(update);
  } catch {
    throw new ApiError(422, 'invalid_update', 'This change could not be read.');
  }
  return update;
}

/** Saves an edit, records where this tab's cursor is, or both. The role is checked again on every call. */
export async function syncDocument(caller: Caller, documentId: string, input: z.infer<typeof syncInput>): Promise<SyncResult> {
  const update = input.update ? decodeUpdate(input.update) : null;
  let saved: { seq: number; savedAt: Date } | null = null;
  if (update) {
    saved = await db().transaction(async (tx) => {
      await authorize(tx, documentId, caller.id, 'edit');
      return appendUpdate(tx, documentId, caller.id, update);
    });
  } else {
    await authorize(db(), documentId, caller.id, 'view');
  }
  if (input.presence !== undefined) await recordPresence(caller.id, documentId, input.clientId, input.presence);
  return { seq: saved?.seq ?? null, savedAt: saved?.savedAt.toISOString() ?? null };
}

async function recordPresence(
  userId: string, documentId: string, clientId: number, state: { cursor: unknown } | null,
): Promise<void> {
  const thisTab = and(eq(presence.documentId, documentId), eq(presence.clientId, clientId));
  if (state === null) {
    await db().delete(presence).where(and(thisTab, eq(presence.userId, userId)));
    return;
  }
  const updatedAt = new Date();
  const [row] = await db()
    .insert(presence)
    .values({ documentId, clientId, userId, cursor: state.cursor, updatedAt })
    // The condition stops anyone from moving another person's cursor by reusing their tab id.
    .onConflictDoUpdate({
      target: [presence.documentId, presence.clientId],
      set: { cursor: state.cursor, updatedAt },
      setWhere: eq(presence.userId, userId),
    })
    .returning({ clientId: presence.clientId });
  if (!row) throw forbidden('This tab id belongs to someone else.');
  await db()
    .delete(presence)
    .where(and(eq(presence.documentId, documentId), lt(presence.updatedAt, new Date(updatedAt.getTime() - 2 * PRESENCE_LASTS_MS))));
}

/** Tabs that have the document open. Names and colors come from the account, never from the browser. */
async function openTabs(documentId: string): Promise<{ tabs: OpenTab[]; signature: string }> {
  const rows = await db()
    .select({
      clientId: presence.clientId,
      cursor: presence.cursor,
      updatedAt: presence.updatedAt,
      user: { id: user.id, name: user.name, color: user.color },
    })
    .from(presence)
    .innerJoin(user, eq(user.id, presence.userId))
    .where(and(eq(presence.documentId, documentId), gt(presence.updatedAt, new Date(Date.now() - PRESENCE_LASTS_MS))))
    .orderBy(asc(presence.clientId));
  return {
    tabs: rows.map(({ clientId, cursor, user: person }) => ({ clientId, user: person, cursor: cursor as OpenTab['cursor'] })),
    signature: rows.map((row) => `${row.clientId}:${row.updatedAt.getTime()}`).join(),
  };
}

const message = (event: string, data: unknown, id?: number) =>
  `${id === undefined ? '' : `id: ${id}\n`}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

interface StreamInput {
  documentId: string;
  userId: string;
  role: Role;
  activity: number;
  since: number;
  signal: AbortSignal;
}

/**
 * What an open document receives. Postgres is the only thing server instances share, so each stream reads the edit
 * log itself at a short interval. It works on whichever instance it lands on, can't miss a numbered edit, and
 * re-reads the person's role every time, which is how a removed collaborator is cut off while the page is open.
 */
async function* liveEvents(input: StreamInput): AsyncGenerator<string> {
  const { documentId, userId, signal } = input;
  const endAt = Date.now() + RENEW_AFTER_MS;
  let { role, activity, since } = input;
  let shownTabs = '';
  let lastSent = Date.now();
  yield `retry: 1000\n\n${message('ready', { role })}`;
  while (!signal.aborted) {
    const access = await findAccess(db(), documentId, userId);
    if (!access || access.deletedAt) {
      yield message('access', { role: null });
      return;
    }
    const events: string[] = [];
    if (access.role !== role) {
      role = access.role;
      events.push(message('access', { role }));
    }
    if (access.seq > since) {
      const { update, seq } = await updatesSince(db(), documentId, since);
      since = seq;
      events.push(message('update', { update: Buffer.from(update).toString('base64') }, seq));
    }
    if (access.activity !== activity) {
      activity = access.activity;
      events.push(message('changed', {}));
    }
    const { tabs, signature } = await openTabs(documentId);
    if (signature !== shownTabs) {
      shownTabs = signature;
      events.push(message('people', { tabs }));
    }
    if (events.length === 0 && Date.now() - lastSent > KEEP_ALIVE_MS) events.push(': still here\n\n');
    if (events.length > 0) {
      lastSent = Date.now();
      yield events.join('');
    }
    if (Date.now() >= endAt) {
      yield message('renew', {});
      return;
    }
    await sleep(CHECK_EVERY_MS, undefined, { signal });
  }
}

export async function openStream(caller: Caller, documentId: string, since: number, requestSignal: AbortSignal): Promise<Response> {
  const { role, activity } = await authorize(db(), documentId, caller.id, 'view');
  const closed = new AbortController();
  const signal = AbortSignal.any([requestSignal, closed.signal]);
  const events = liveEvents({ documentId, userId: caller.id, role, activity, since, signal });
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        // The browser reconnects and resumes from the last number it saw, so ending the stream loses nothing.
        if (!signal.aborted) console.error(JSON.stringify({ level: 'error', event: 'stream_failed', message: String(error).split('\n')[0] }));
        controller.close();
      }
    },
    cancel: () => closed.abort(),
  });
  return new Response(body, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' },
  });
}

