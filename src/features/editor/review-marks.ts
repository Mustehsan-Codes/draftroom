import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import type * as Y from 'yjs';
import { locate, type Anchor, type TextSource } from '@/shared/anchors';

export interface ReviewMark {
  id: string;
  anchor: Anchor;
  /** Set for suggestions: the words to replace, and what to replace them with. */
  suggestion?: { originalText: string; suggestedText: string };
}

interface MarksState {
  marks: ReviewMark[];
  activeId: string | null;
  decorations: DecorationSet;
}

const marksKey = new PluginKey<MarksState>('reviewMarks');

interface SyncState {
  doc: Y.Doc;
  type: Y.XmlFragment;
  binding: { mapping: TextSource['mapping'] } | null;
  isChangeOrigin: boolean;
}

const syncState = (state: EditorState) => ySyncPluginKey.getState(state) as SyncState | undefined;

export function textSource(state: EditorState): TextSource | null {
  const sync = syncState(state);
  return sync?.binding ? { doc: sync.doc, type: sync.type, mapping: sync.binding.mapping } : null;
}

/** Where a mark's words are now, or null when they were removed or, for a suggestion, changed. */
export function rangeOf(state: EditorState, { anchor, suggestion }: ReviewMark): { from: number; to: number } | null {
  const source = textSource(state);
  if (!source) return null;
  const from = locate(source, anchor.from);
  const to = suggestion && from !== null ? from + suggestion.originalText.length : locate(source, anchor.to);
  if (from === null || to === null || from >= to || to > state.doc.content.size) return null;
  if (suggestion && state.doc.textBetween(from, to, '\n', '\n') !== suggestion.originalText) return null;
  return { from, to };
}

function draw(state: EditorState, marks: ReviewMark[], activeId: string | null): DecorationSet {
  const decorations = marks.flatMap((mark) => {
    const range = rangeOf(state, mark);
    if (!range) return [];
    const { id, suggestion } = mark;
    if (!suggestion) {
      const style = `comment-mark${id === activeId ? ' is-active' : ''}`;
      return [Decoration.inline(range.from, range.to, { class: style, 'data-review-id': id })];
    }
    const replacement = () => {
      const element = document.createElement('span');
      element.className = 'suggestion-new';
      element.dataset.reviewId = id;
      element.textContent = suggestion.suggestedText;
      return element;
    };
    return [
      Decoration.inline(range.from, range.to, { class: 'suggestion-old', 'data-review-id': id }),
      ...(suggestion.suggestedText ? [Decoration.widget(range.to, replacement, { side: -1, key: `${id}:${suggestion.suggestedText}` })] : []),
    ];
  });
  return DecorationSet.create(state.doc, decorations);
}

/** Highlights commented text and shows suggested replacements in place. Nothing here changes the document. */
export const ReviewMarks = Extension.create<{ onOpen: (id: string) => void }>({
  name: 'reviewMarks',
  addOptions: () => ({ onOpen: () => undefined }),
  addProseMirrorPlugins() {
    const { onOpen } = this.options;
    return [
      new Plugin<MarksState>({
        key: marksKey,
        state: {
          init: () => ({ marks: [], activeId: null, decorations: DecorationSet.empty }),
          apply(transaction, previous, _oldState, newState) {
            const next = transaction.getMeta(marksKey) as Pick<MarksState, 'marks' | 'activeId'> | undefined;
            // Text from someone else replaces the whole editor document, so positions are looked up again.
            if (next || syncState(newState)?.isChangeOrigin) {
              const { marks, activeId } = next ?? previous;
              return { marks, activeId, decorations: draw(newState, marks, activeId) };
            }
            if (!transaction.docChanged) return previous;
            return { ...previous, decorations: previous.decorations.map(transaction.mapping, transaction.doc) };
          },
        },
        props: {
          decorations: (state) => marksKey.getState(state)?.decorations,
          handleClick(_view, _position, event) {
            const id = event.target instanceof Element && event.target.closest<HTMLElement>('[data-review-id]')?.dataset.reviewId;
            if (id) onOpen(id);
            return false;
          },
        },
      }),
    ];
  },
});

export const showMarks = (state: EditorState, marks: ReviewMark[], activeId: string | null) =>
  state.tr.setMeta(marksKey, { marks, activeId });
