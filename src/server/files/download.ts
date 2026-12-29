import { and, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { attachments } from '../db/schema';
import { authorize } from '../documents/access';
import { loadDocument, yDocToContent } from '../documents/store';
import { notFound } from '../http/errors';
import { toMarkdown } from './convert';

export type ExportFormat = 'markdown' | 'pdf';

/** A name every system accepts, taken from the document's title. */
export function safeFilename(title: string): string {
  const name = title.replace(/[\p{Cc}\\/:*?"<>|]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 100).trim();
  return name || 'Document';
}

/** Always a download, never shown in the page. The second name carries characters the first can't (RFC 6266). */
function download(body: Uint8Array | string, filename: string, type: string): Response {
  const plain = filename.normalize('NFKD').replace(/[^\x20-\x7e]+/g, '').replace(/["\\]/g, '').trim().replace(/^\./, 'Document.') || 'Document';
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(typeof body === 'string' ? body : new Uint8Array(body), {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`,
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function exportDocument(callerId: string, documentId: string, format: ExportFormat): Promise<Response> {
  const { title } = await authorize(db(), documentId, callerId, 'view');
  const content = yDocToContent((await loadDocument(db(), documentId)).doc);
  const name = safeFilename(title);
  if (format === 'markdown') return download(toMarkdown(content), `${name}.md`, 'text/markdown; charset=utf-8');
  // Loaded only when needed: it is by far the largest dependency.
  const { renderPdf } = await import('./pdf');
  return download(await renderPdf(title, content), `${name}.pdf`, 'application/pdf');
}

/** The file a document was imported from, exactly as it was uploaded. */
export async function downloadAttachment(callerId: string, documentId: string, attachmentId: string): Promise<Response> {
  await authorize(db(), documentId, callerId, 'view');
  const [file] = await db()
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, attachmentId), eq(attachments.documentId, documentId)));
  if (!file) throw notFound('File');
  return download(file.data, file.filename, 'application/octet-stream');
}
