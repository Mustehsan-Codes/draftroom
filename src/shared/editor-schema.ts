import { getSchema, type JSONContent } from '@tiptap/core';
import { TextAlign } from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

/** The only links that may be stored from an import, shown, or exported. */
export function isSafeLink(href: unknown): href is string {
  return typeof href === 'string' && SAFE_LINK.test(href.trim());
}

/**
 * What a document may contain. The editor, the importers, the exporters and the server all build on this list,
 * so none of them can disagree about what is valid. Undo comes from the collaboration extension instead.
 */
export const documentExtensions = [
  StarterKit.configure({
    undoRedo: false,
    trailingNode: false,
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      isAllowedUri: (url) => isSafeLink(url),
      HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
    },
  }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];

export const documentSchema = getSchema(documentExtensions);

/** Name of the shared text inside the Yjs document. */
export const TEXT_FIELD = 'default';

export const EMPTY_DOCUMENT: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };

/** Reading text of a document, one line per block. */
export function plainTextOf(node: JSONContent): string {
  const lines: string[] = [];
  const visit = (current: JSONContent) => {
    const children = current.content ?? [];
    const inline = children.some((child) => child.type === 'text' || child.type === 'hardBreak');
    if (inline) lines.push(children.map((child) => (child.type === 'hardBreak' ? '\n' : (child.text ?? ''))).join(''));
    else children.forEach(visit);
  };
  visit(node);
  return lines.join('\n');
}
