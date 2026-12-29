import type { JSONContent } from '@tiptap/core';
import { generateJSON } from '@tiptap/html/server';
import { MarkdownManager } from '@tiptap/markdown';
import mammoth from 'mammoth';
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

export const fromMarkdown = (text: string): JSONContent => cleanContent(markdown.parse(text));

export async function fromWord(bytes: Uint8Array): Promise<JSONContent> {
  const { value } = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    // Word's underline is skipped by default. Pictures aren't supported, so their data is never read.
    { styleMap: ['u => u'], convertImage: mammoth.images.imgElement(async () => ({ src: '' })) },
  );
  return cleanContent(generateJSON(value, documentExtensions) as JSONContent);
}

export const toMarkdown = (content: JSONContent): string => `${markdown.serialize(content).trim()}\n`;
