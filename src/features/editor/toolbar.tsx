'use client';

import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Redo2, RemoveFormatting, Strikethrough, Underline, Undo2,
} from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { LinkControl } from './link-control';

const STYLES = [
  { value: '0', label: 'Paragraph' },
  { value: '1', label: 'Heading 1' },
  { value: '2', label: 'Heading 2' },
  { value: '3', label: 'Heading 3' },
];
const ALIGNMENTS = [
  { value: 'left', label: 'Align left', icon: AlignLeft, shortcut: 'Ctrl+Shift+L' },
  { value: 'center', label: 'Align center', icon: AlignCenter, shortcut: 'Ctrl+Shift+E' },
  { value: 'right', label: 'Align right', icon: AlignRight, shortcut: 'Ctrl+Shift+R' },
  { value: 'justify', label: 'Justify', icon: AlignJustify, shortcut: 'Ctrl+Shift+J' },
];

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-rule" aria-hidden />;

export function clearFormatting(editor: Editor): boolean {
  return editor.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run();
}

export function Toolbar({ editor }: { editor: Editor }) {
  const now = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
      style: String([1, 2, 3].find((level) => current.isActive('heading', { level })) ?? 0),
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      strike: current.isActive('strike'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      align: ALIGNMENTS.find(({ value }) => current.isActive({ textAlign: value }))?.value ?? 'left',
    }),
  });
  const run = () => editor.chain().focus();

  return (
    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5 overflow-x-auto px-3 py-1.5 sm:px-4">
      <IconButton icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!now.canUndo} onClick={() => run().undo().run()} />
      <IconButton icon={Redo2} label="Redo" shortcut="Ctrl+Y" disabled={!now.canRedo} onClick={() => run().redo().run()} />
      <Divider />
      <select
        aria-label="Text style" value={now.style}
        className="h-9 shrink-0 rounded-control bg-transparent px-2 text-sm font-medium hover:bg-ink/7"
        onChange={(event) => {
          const level = Number(event.target.value);
          if (level === 0) run().setParagraph().run();
          else run().setHeading({ level: level as 1 | 2 | 3 }).run();
        }}
      >
        {STYLES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <Divider />
      <IconButton icon={Bold} label="Bold" shortcut="Ctrl+B" pressed={now.bold} onClick={() => run().toggleBold().run()} />
      <IconButton icon={Italic} label="Italic" shortcut="Ctrl+I" pressed={now.italic} onClick={() => run().toggleItalic().run()} />
      <IconButton icon={Underline} label="Underline" shortcut="Ctrl+U" pressed={now.underline} onClick={() => run().toggleUnderline().run()} />
      <IconButton icon={Strikethrough} label="Strikethrough" shortcut="Ctrl+Shift+S" pressed={now.strike} onClick={() => run().toggleStrike().run()} />
      <LinkControl editor={editor} />
      <Divider />
      <IconButton icon={List} label="Bulleted list" shortcut="Ctrl+Shift+8" pressed={now.bulletList} onClick={() => run().toggleBulletList().run()} />
      <IconButton icon={ListOrdered} label="Numbered list" shortcut="Ctrl+Shift+7" pressed={now.orderedList} onClick={() => run().toggleOrderedList().run()} />
      <Divider />
      {ALIGNMENTS.map(({ value, label, icon, shortcut }) => (
        <IconButton key={value} icon={icon} label={label} shortcut={shortcut} pressed={now.align === value} onClick={() => run().setTextAlign(value).run()} />
      ))}
      <Divider />
      <IconButton icon={RemoveFormatting} label="Clear formatting" shortcut="Ctrl+\" onClick={() => clearFormatting(editor)} />
    </div>
  );
}
