import type { JSONContent } from '@tiptap/core';
import { and, count, eq, gt } from 'drizzle-orm';
import { plainTextOf } from '@/shared/editor-schema';
import { LIMITS } from '@/shared/product';
import { db } from '../db/client';
import { attachments } from '../db/schema';
import { createDocument, insertVersion } from '../documents/store';
import { ApiError, tooLarge } from '../http/errors';
import { fromMarkdown, fromPlainText, fromWord } from './convert';
import { listZip } from './zip';

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;

type Kind = 'text' | 'markdown' | 'word';

/** What a browser may call each kind of file. An empty or generic type is common, so the content is checked too. */
const KINDS: Record<string, { kind: Kind; types: string[] }> = {
  txt: { kind: 'text', types: ['text/plain'] },
  md: { kind: 'markdown', types: ['text/markdown', 'text/x-markdown', 'text/plain'] },
  markdown: { kind: 'markdown', types: ['text/markdown', 'text/x-markdown', 'text/plain'] },
  docx: { kind: 'word', types: [WORD] },
};
const UNSPECIFIED = ['', 'application/octet-stream'];

const unsupported = (message: string) => new ApiError(415, 'unsupported_file', message);

function kindOf(file: File): Kind {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
  const known = Object.hasOwn(KINDS, extension) ? KINDS[extension] : undefined;
  if (!known) throw unsupported('Choose a .docx, .md or .txt file.');
  const type = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!UNSPECIFIED.includes(type) && !known.types.includes(type)) throw unsupported(`This file says it is ${type}, which doesn’t match its name.`);
  return known.kind;
}

function readText(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!text.includes('\0')) return text;
  } catch {
    // Reported below, together with binary files that happen to decode.
  }
  throw unsupported('This isn’t a readable text file. Save it as UTF-8 text and try again.');
}

function assertWordFile(bytes: Uint8Array): void {
  const entries = listZip(bytes);
  if (!entries?.some((entry) => entry.name === 'word/document.xml')) throw unsupported('This isn’t a Word document, or it is damaged.');
  if (entries.reduce((total, entry) => total + entry.size, 0) > MAX_UNPACKED_BYTES) throw tooLarge('This document is too large once unpacked.');
}

function assertLength(text: string): void {
  if (text.length > LIMITS.importCharacters) throw tooLarge('This document is too long to edit here. The limit is one million characters.');
}

async function convert(kind: Kind, bytes: Uint8Array): Promise<JSONContent> {
  if (kind === 'word') assertWordFile(bytes);
  const text = kind === 'word' ? '' : readText(bytes);
  assertLength(text);
  let content: JSONContent;
  try {
    if (kind === 'word') content = await fromWord(bytes);
    else content = kind === 'markdown' ? fromMarkdown(text) : fromPlainText(text);
  } catch {
    throw new ApiError(422, 'unreadable_file', 'This file couldn’t be converted. It may be damaged.');
  }
  if (kind === 'word') assertLength(plainTextOf(content));
  return content;
}

/** The file's own name without folders, control characters or its extension. */
function titleFrom(filename: string): string {
  const title = filename.replace(/\.[^.]+$/, '').replace(/[\p{Cc}/\\]+/gu, ' ').trim();
  return title.slice(0, LIMITS.title) || 'Imported document';
}

export async function importDocument(callerId: string, file: File): Promise<{ id: string; title: string }> {
  const kind = kindOf(file);
  if (file.size === 0) throw new ApiError(422, 'empty_file', 'This file is empty.');
  if (file.size > LIMITS.importBytes) throw tooLarge('Files can be up to 4 MB.');
  const [recent] = await db()
    .select({ total: count() })
    .from(attachments)
    .where(and(eq(attachments.uploadedBy, callerId), gt(attachments.createdAt, new Date(Date.now() - 60 * 60 * 1000))));
  if ((recent?.total ?? 0) >= LIMITS.importsPerHour) throw new ApiError(429, 'too_many_imports', 'You’ve imported a lot in the last hour. Try again later.');

  const bytes = new Uint8Array(await file.arrayBuffer());
  const content = await convert(kind, bytes);
  const title = titleFrom(file.name);
  const id = await db().transaction(async (tx) => {
    const documentId = await createDocument(tx, { ownerId: callerId, title, content });
    await tx.insert(attachments).values({
      documentId, uploadedBy: callerId, filename: file.name.slice(0, 255), mimeType: file.type || 'application/octet-stream', size: bytes.length, data: bytes,
    });
    await insertVersion(tx, documentId, { authorId: callerId, kind: 'imported' });
    return documentId;
  });
  return { id, title };
}
