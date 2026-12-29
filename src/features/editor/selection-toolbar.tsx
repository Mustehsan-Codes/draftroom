'use client';

import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import { Bold, Italic, MessageSquarePlus, PenLine, Underline } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { keepFocusInText } from './toolbar';

interface SelectionToolbarProps {
  editor: Editor;
  canEdit: boolean;
  onComment: () => void;
  onSuggest: () => void;
}

/** Appears over selected text. Commenters see only the two review actions. */
export function SelectionToolbar({ editor, canEdit, onComment, onSuggest }: SelectionToolbarProps) {
  const now = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      // A suggestion replaces words inside one paragraph.
      oneParagraph: current.state.selection.$from.sameParent(current.state.selection.$to),
    }),
  });
  const action = 'inline-flex h-9 items-center gap-2 rounded-control px-3 text-sm font-medium transition-colors enabled:hover:bg-ink/7 disabled:opacity-40';
  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state, element }) => !state.selection.empty && (editor.isFocused || !editor.isEditable || element.contains(document.activeElement))}
      options={{ placement: 'top', offset: 8, flip: true, shift: { padding: 8 } }}
      className="z-30 flex animate-appear items-center gap-0.5 rounded-panel border border-rule bg-page p-1.5 shadow-float"
      role="toolbar" aria-label="Selected text" onMouseDown={keepFocusInText}
    >
      {canEdit && (
        <>
          <IconButton icon={Bold} label="Bold" pressed={now.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
          <IconButton icon={Italic} label="Italic" pressed={now.italic} onClick={() => editor.chain().focus().toggleItalic().run()} />
          <IconButton icon={Underline} label="Underline" pressed={now.underline} onClick={() => editor.chain().focus().toggleUnderline().run()} />
          <span className="mx-1 h-5 w-px bg-rule" aria-hidden />
        </>
      )}
      <button type="button" className={action} onClick={onComment}><MessageSquarePlus size={17} aria-hidden /> Comment</button>
      <button type="button" className={action} disabled={!now.oneParagraph} title={now.oneParagraph ? undefined : 'Select text within one paragraph'} onClick={onSuggest}>
        <PenLine size={17} aria-hidden /> Suggest
      </button>
    </BubbleMenu>
  );
}
