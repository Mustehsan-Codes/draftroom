import { absolutePositionToRelativePosition, relativePositionToAbsolutePosition } from '@tiptap/y-tiptap';
import * as Y from 'yjs';

/** A stretch of text, held by Yjs relative positions so it follows its words as the document changes. */
export interface Anchor {
  from: unknown;
  to: unknown;
}

/** The shared text together with its link to the editor's node positions. */
export interface TextSource {
  doc: Y.Doc;
  type: Y.XmlFragment;
  mapping: Parameters<typeof relativePositionToAbsolutePosition>[3];
}

export function anchorAt({ type, mapping }: TextSource, from: number, to: number): Anchor {
  const at = (position: number) => Y.relativePositionToJSON(absolutePositionToRelativePosition(position, type, mapping)) as unknown;
  return { from: at(from), to: at(to) };
}

/** Where a stored position is now, or null when it can't be placed any more. */
export function locate({ doc, type, mapping }: TextSource, position: unknown): number | null {
  try {
    return relativePositionToAbsolutePosition(doc, type, Y.createRelativePositionFromJSON(position), mapping);
  } catch {
    return null;
  }
}
