import type { JSONContent } from '@tiptap/core';
import { generateJSON } from '@tiptap/html/server';
import { MarkdownManager } from '@tiptap/markdown';
import mammoth from 'mammoth';
import { Marked, type Tokens } from 'marked';
import { documentExtensions, documentSchema, EMPTY_DOCUMENT, isSafeLink } from '@/shared/editor-schema';

const markdown = new MarkdownManager({ extensions: documentExtensions });

/** Keeps only what the document schema allows, and only links that are safe to open. */
export function cleanContent(content: JSONContent): JSONContent {
  const clean = (node: JSONContent): JSONContent => ({
    ...node,
    ...(node.marks && { marks: node.marks.filter((mark) => mark.type !== 'link' || isSafeLink(mark.attrs?.href)) }),
    ...(node.content && { content: node.content.map(clean) }),
  });
  const root = documentSchema.nodeFromJSON(content.content?.length ? clean(content) : EMPTY_DOCUMENT);
  root.check();
  return root.toJSON() as JSONContent;
}

/** Blank lines separate paragraphs; single line breaks are kept inside them. */
export function fromPlainText(text: string): JSONContent {
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((block) => block.replace(/^\n+|\n+$/g, '')).filter(Boolean);
  return cleanContent({
    type: 'doc',
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: paragraph.split('\n').flatMap((line, index): JSONContent[] => [
        ...(index > 0 ? [{ type: 'hardBreak' }] : []),
        ...(line ? [{ type: 'text', text: line }] : []),
      ]),
    })),
  });
}

/** The parser fits whatever it meets into the document's structure, so an unusual file loses styling, not text. */
const fromHtml = (html: string): JSONContent =>
  // Documents have three heading levels; deeper ones become the third.
  cleanContent(generateJSON(html.replace(/(<\/?h)[4-6]\b/g, (_, tag: string) => `${tag}3`), documentExtensions) as JSONContent);

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const markdownToHtml = new Marked({
  renderer: {
    html({ text, block }: Tokens.HTML | Tokens.Tag) {
      // Markdown has no underline of its own, so our export writes this tag. All other HTML is shown as plain text.
      if (/^<\/?u>$/i.test(text)) return text;
      if (text.startsWith('<!--')) return '';
      return block ? `<p>${escapeHtml(text)}</p>` : escapeHtml(text);
    },
    checkbox: ({ checked }) => (checked ? '☑ ' : '☐ '),
    image: ({ text }) => escapeHtml(text),
    table({ header, rows }) {
      const line = (cells: Tokens.TableCell[]) => cells.map((cell) => this.parser.parseInline(cell.tokens)).join(' | ');
      return [`<p><strong>${line(header)}</strong></p>`, ...rows.map((row) => `<p>${line(row)}</p>`)].join('');
    },
  },
});

export const fromMarkdown = (text: string): JSONContent =>
  // The converter ends every code block with a line break that isn't in the file.
  fromHtml(markdownToHtml.parse(text, { async: false }).replace(/\n<\/code><\/pre>/g, '</code></pre>'));

export async function fromWord(bytes: Uint8Array): Promise<JSONContent> {
  const { value } = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    // Word's underline is skipped by default. Pictures aren't supported, so their data is never read.
    { styleMap: ['u => u'], convertImage: mammoth.images.imgElement(async () => ({ src: '' })) },
  );
  // One line per table row, as in Markdown.
  return fromHtml(value.replace(/<\/p><\/t[dh]><t[dh][^>]*><p>/g, ' | '));
}

export const toMarkdown = (content: JSONContent): string => `${markdown.serialize(content).trim()}\n`;
