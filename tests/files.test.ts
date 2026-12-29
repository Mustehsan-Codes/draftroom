import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import type { JSONContent } from '@tiptap/core';
import { beforeAll, describe, expect, test } from 'vitest';
import * as attachmentRoute from '@/app/api/documents/[id]/attachments/[attachmentId]/route';
import * as attachmentsRoute from '@/app/api/documents/[id]/attachments/route';
import * as exportRoute from '@/app/api/documents/[id]/export/route';
import * as documentRoute from '@/app/api/documents/[id]/route';
import * as importRoute from '@/app/api/import/route';
import type { Database } from '@/server/db/client';
import { attachments } from '@/server/db/schema';
import { createDocument } from '@/server/documents/store';
import { fromMarkdown, toMarkdown } from '@/server/files/convert';
import { safeFilename } from '@/server/files/download';
import type { DocumentWithContent } from '@/shared/contracts';
import { plainTextOf } from '@/shared/editor-schema';
import { newUser, startDatabase, textContent, type TestUser } from './harness';

let database: Database;
let owner: TestUser;

beforeAll(async () => {
  database = await startDatabase();
  owner = await newUser('Ida Importer');
});

const upload = (name: string, data: string | Uint8Array, type = '') => {
  const form = new FormData();
  form.set('file', new File([typeof data === 'string' ? data : new Uint8Array(data)], name, { type }));
  return owner.call<{ id: string; title: string; error?: { code: string } }>(importRoute.POST, 'POST', { form });
};

async function imported(name: string, data: string | Uint8Array, type?: string): Promise<DocumentWithContent> {
  const { status, body } = await upload(name, data, type);
  expect(status, JSON.stringify(body)).toBe(201);
  return (await owner.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id: body.id } })).body;
}

const marksIn = (node: JSONContent): JSONContent[] => [...(node.marks ?? []).map((mark) => ({ ...mark, text: node.text })), ...(node.content ?? []).flatMap(marksIn)] as JSONContent[];
const blocks = (content: JSONContent) => content.content!.map((node) => node.type);

/** A ZIP whose table of contents can claim any unpacked size. */
function zip(name: string, claimedSize: number): Uint8Array {
  const data = deflateRawSync(Buffer.from('x'));
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(data.length, 18);
  header.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt32LE(claimedSize, 24);
  entry.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  return Buffer.concat([header, Buffer.from(name), data, entry, Buffer.from(name), end]);
}

describe('importing', () => {
  test('plain text keeps its paragraphs and line breaks', async () => {
    const { title, content } = await imported('shopping list.txt', 'First\r\nsecond line\r\n\r\n\r\nNext paragraph', 'text/plain');
    expect(title).toBe('shopping list');
    expect(blocks(content)).toEqual(['paragraph', 'paragraph']);
    expect(plainTextOf(content)).toBe('First\nsecond line\nNext paragraph');
  });

  test('Markdown keeps headings, lists, emphasis and links', async () => {
    const { content } = await imported('notes.md', '# Title\n\nSome **bold** and [a link](https://example.com).\n\n1. one\n2. two\n');
    expect(blocks(content)).toEqual(['heading', 'paragraph', 'orderedList']);
    expect(marksIn(content).map((mark) => [mark.type, mark.text])).toEqual([['bold', 'bold'], ['link', 'a link']]);
  });

  test('Word keeps headings, lists, emphasis and safe links', async () => {
    const { content, title } = await imported('meeting-notes.docx', await readFile('tests/fixtures/meeting-notes.docx'));
    expect(title).toBe('meeting-notes');
    expect(blocks(content)).toEqual(['heading', 'paragraph', 'bulletList', 'paragraph']);
    expect(marksIn(content).map((mark) => [mark.type, mark.text])).toEqual([['bold', 'Thursday'], ['italic', 'room two'], ['underline', 'on time'], ['link', 'Agenda']]);
  });

  test('everyday Markdown imports with all its words, whatever it contains', async () => {
    const { content } = await imported('readme.md', [
      '#### Deep heading',
      '- [ ] open task\n- [x] done task',
      '| Name | Role |\n|---|---|\n| Tom | Editor |',
      '**[`npm test`](https://example.com)** runs *`everything`*',
      '![logo](logo.png)',
      '<!-- a note for authors -->',
      '```js\nconst a = 1;\n```',
    ].join('\n\n'));
    expect(blocks(content)).toEqual(['heading', 'bulletList', 'paragraph', 'paragraph', 'paragraph', 'paragraph', 'codeBlock']);
    expect(plainTextOf(content)).toBe(
      'Deep heading\n☐ open task\n☑ done task\nName | Role\nTom | Editor\nnpm test runs everything\nlogo\nconst a = 1;',
    );
  });

  test('a Word table becomes one line per row', async () => {
    const { content } = await imported('rota.docx', await readFile('tests/fixtures/rota-table.docx'));
    expect(plainTextOf(content)).toBe('Rota\nDay | Person\nMonday | Grace\nEnd of the rota.');
    expect(content.content![0]).toMatchObject({ type: 'heading', attrs: { level: 3 } });
  });

  test('scripts and unsafe links never reach the document', async () => {
    const source = '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[click](javascript:alert(1)) [data](data:text/html,x)\n';
    const { content } = await imported('hostile.md', source);
    expect(marksIn(content)).toEqual([]);
    expect(blocks(content).every((type) => type === 'paragraph')).toBe(true);
  });

  test('the original file is kept and comes back unchanged, as a download', async () => {
    const original = '# Kept\n';
    const { id, attachments: [file] } = await imported('kept.md', original);
    const response = await owner.raw(attachmentRoute.GET, 'GET', { params: { id, attachmentId: file!.id } });
    expect(await response.text()).toBe(original);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('content-disposition')).toContain('attachment; filename="kept.md"');
  });

  test.each([
    ['a program', 'setup.exe', 'MZ', '', 415],
    ['a file without an extension', 'README', 'text', '', 415],
    ['a type that contradicts the name', 'notes.md', 'text', 'image/png', 415],
    ['binary data named .txt', 'data.txt', new Uint8Array([0xff, 0xfe, 0x00, 0x01]), '', 415],
    ['text named .docx', 'fake.docx', 'just text', '', 415],
    ['a ZIP that isn’t a Word file', 'photos.docx', zip('photo.jpg', 10), '', 415],
    ['a Word file that unpacks to 50 MB', 'bomb.docx', zip('word/document.xml', 50 * 1024 * 1024), '', 413],
    ['a damaged Word file', 'broken.docx', zip('word/document.xml', 1), '', 422],
    ['an empty file', 'empty.txt', '', '', 422],
    ['more than a million characters', 'novel.md', 'a'.repeat(1_000_001), '', 413],
    ['a file over 4 MB', 'large.txt', 'a'.repeat(4 * 1024 * 1024 + 1), '', 413],
  ])('refuses %s', async (_what, name, data, type, status) => {
    const before = (await database.select({ id: attachments.id }).from(attachments)).length;
    const reply = await upload(name, data, type);
    expect(reply.status, JSON.stringify(reply.body)).toBe(status);
    expect((await database.select({ id: attachments.id }).from(attachments)).length).toBe(before);
  });
});

describe('inserting into a document', () => {
  const insert = (id: string, name: string, data: string) => {
    const form = new FormData();
    form.set('file', new File([data], name));
    return owner.call<{ content: JSONContent }>(attachmentsRoute.POST, 'POST', { params: { id }, form });
  };

  test('returns the content for the editor and attaches the original; the text changes only through the editor', async () => {
    const id = await createDocument(database, { ownerId: owner.id, title: 'Draft', content: textContent('Before') });
    const { status, body } = await insert(id, 'more.md', '## More\n\n- one\n');
    expect(status).toBe(201);
    expect(blocks(body.content)).toEqual(['heading', 'bulletList']);
    const document = (await owner.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id } })).body;
    expect(document.attachments.map(({ filename }) => filename)).toEqual(['more.md']);
    expect(plainTextOf(document.content)).toBe('Before');
  });

  test('refuses other types, and text too long for one edit, without keeping the file', async () => {
    const id = await createDocument(database, { ownerId: owner.id, title: 'Draft', content: textContent('Before') });
    expect((await insert(id, 'photo.png', 'x')).status).toBe(415);
    expect((await insert(id, 'long.txt', 'a'.repeat(600_000))).status).toBe(413);
    expect((await owner.call<DocumentWithContent>(documentRoute.GET, 'GET', { params: { id } })).body.attachments).toEqual([]);
  });
});

describe('exporting', () => {
  const download = (id: string, format: string) => owner.raw(exportRoute.GET, 'GET', { params: { id }, query: `?format=${format}` });

  test('Markdown survives a round trip', () => {
    const source = '# Title\n\nSome **bold**, *italic* and [a link](https://example.com).\n\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n';
    expect(toMarkdown(fromMarkdown(source))).toBe(source);
  });

  test('PDF is a real PDF, also for an empty document and an awkward title', async () => {
    const id = await createDocument(database, { ownerId: owner.id, title: 'Q3 / “Plan”: naïve? 計画' });
    const response = await download(id, 'pdf');
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe('%PDF-');
    expect(response.headers.get('content-type')).toBe('application/pdf');
    const disposition = response.headers.get('content-disposition')!;
    expect(disposition).toMatch(/^attachment; filename="[\x20-\x7e]+\.pdf"; filename\*=UTF-8''[A-Za-z0-9%._-]+$/);
    expect(decodeURIComponent(disposition.split("''")[1]!)).toBe('Q3 “Plan” naïve 計画.pdf');
  });

  test('an unknown format is refused', async () => {
    const id = await createDocument(database, { ownerId: owner.id, title: 'x', content: textContent('x') });
    expect((await download(id, 'exe')).status).toBe(422);
  });

  test.each([['../../etc/passwd', 'etc passwd'], ['...', 'Document'], ['a\r\nSet-Cookie: x', 'a Set-Cookie x'], ['  spaced   out ', 'spaced out']])('file name for %j', (title, expected) => {
    expect(safeFilename(title)).toBe(expected);
  });
});
