'use client';

import type { JSONContent } from '@tiptap/core';
import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, ChevronDown, Code, Ellipsis, FileUp, Italic, List, ListOrdered, Minus, Quote, Redo2, RemoveFormatting,
  Strikethrough, Underline, Undo2,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Menu, MenuChoices, MenuItem, MenuLine } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { LinkControl } from './link-control';

const STYLES = [
  { value: 'text', label: 'Paragraph', className: 'font-page text-[0.9375rem]' },
  { value: '1', label: 'Heading 1', className: 'font-page text-xl font-semibold' },
  { value: '2', label: 'Heading 2', className: 'font-page text-lg font-semibold' },
  { value: '3', label: 'Heading 3', className: 'font-page text-base font-semibold' },
  { value: 'code', label: 'Code block', className: 'font-mono text-[0.8125rem]' },
] as const;
type Style = (typeof STYLES)[number]['value'];

const ALIGNMENTS = [
  { value: 'left', label: 'Align left', icon: AlignLeft },
  { value: 'center', label: 'Align center', icon: AlignCenter },
  { value: 'right', label: 'Align right', icon: AlignRight },
  { value: 'justify', label: 'Justify', icon: AlignJustify },
] as const;

const MENU_BUTTON = 'inline-flex min-h-9 shrink-0 items-center gap-1 rounded-control transition-colors hover:bg-ink/7 data-[state=open]:bg-ink/7';

const Divider = () => <span className="mx-1.5 h-5 w-px shrink-0 bg-rule" aria-hidden />;

/** A click on a toolbar must not take the keyboard away from the text, not even for a moment: the next key would be lost. */
export const keepFocusInText = (event: MouseEvent) => event.preventDefault();

export function clearFormatting(editor: Editor): boolean {
  return editor.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run();
}

/** Adds blocks below the paragraph, list or quote the cursor is in, so that nobody's text is split. An empty line is replaced. */
export function insertBelow(editor: Editor, blocks: JSONContent[]): void {
  const { $to } = editor.state.selection;
  const emptyLine = $to.depth === 1 && $to.parent.content.size === 0;
  const after = $to.depth > 0 ? $to.after(1) : $to.pos;
  editor.chain().insertContentAt(emptyLine ? { from: $to.before(1), to: after } : after, blocks).focus().scrollIntoView().run();
}

function styleOf(editor: Editor): Style {
  if (editor.isActive('codeBlock')) return 'code';
  return (['1', '2', '3'] as const).find((level) => editor.isActive('heading', { level: Number(level) })) ?? 'text';
}

function setStyle(editor: Editor, style: Style): void {
  const chain = editor.chain().focus();
  if (style === 'text') chain.setParagraph().run();
  else if (style === 'code') chain.setCodeBlock().run();
  else chain.setHeading({ level: Number(style) as 1 | 2 | 3 }).run();
}

export function Toolbar({ editor, onInsertFile }: { editor: Editor; onInsertFile: () => void }) {
  const now = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
      style: styleOf(current),
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      bulletList: current.isActive('bulletList'),
      orderedList: current.isActive('orderedList'),
      quote: current.isActive('blockquote'),
      align: ALIGNMENTS.find(({ value }) => current.isActive({ textAlign: value }))?.value ?? 'left',
    }),
  });
  const run = () => editor.chain().focus();
  const backToText = () => editor.view.focus();
  const AlignIcon = ALIGNMENTS.find(({ value }) => value === now.align)!.icon;

  return (
    <div
      role="toolbar" aria-label="Formatting" onMouseDown={keepFocusInText}
      className="flex items-center gap-0.5 overflow-x-auto rounded-panel border border-rule bg-page p-1.5 shadow-raised [scrollbar-width:none]"
    >
      <IconButton icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!now.canUndo} onClick={() => run().undo().run()} />
      <IconButton icon={Redo2} label="Redo" shortcut="Ctrl+Y" disabled={!now.canRedo} onClick={() => run().redo().run()} />
      <Divider />
      <Menu
        align="start" tooltip="Text style" onClosed={backToText}
        trigger={
          <button type="button" aria-label="Text style" className={cn(MENU_BUTTON, 'w-32 justify-between pr-2 pl-3 text-sm font-medium')}>
            {STYLES.find(({ value }) => value === now.style)!.label} <ChevronDown size={15} className="text-pencil" aria-hidden />
          </button>
        }
      >
        <MenuChoices value={now.style} onChange={(style) => setStyle(editor, style)} options={STYLES} />
      </Menu>
      <Divider />
      <IconButton icon={Bold} label="Bold" shortcut="Ctrl+B" pressed={now.bold} onClick={() => run().toggleBold().run()} />
      <IconButton icon={Italic} label="Italic" shortcut="Ctrl+I" pressed={now.italic} onClick={() => run().toggleItalic().run()} />
      <IconButton icon={Underline} label="Underline" shortcut="Ctrl+U" pressed={now.underline} onClick={() => run().toggleUnderline().run()} />
      <LinkControl editor={editor} />
      <Divider />
      <IconButton icon={List} label="Bulleted list" shortcut="Ctrl+Shift+8" pressed={now.bulletList} onClick={() => run().toggleBulletList().run()} />
      <IconButton icon={ListOrdered} label="Numbered list" shortcut="Ctrl+Shift+7" pressed={now.orderedList} onClick={() => run().toggleOrderedList().run()} />
      <IconButton icon={Quote} label="Quote" shortcut="Ctrl+Shift+B" pressed={now.quote} onClick={() => run().toggleBlockquote().run()} />
      <Menu
        align="start" tooltip="Alignment" onClosed={backToText}
        trigger={<button type="button" aria-label="Alignment" className={cn(MENU_BUTTON, 'pr-1.5 pl-2.5')}><AlignIcon size={18} aria-hidden /><ChevronDown size={15} className="text-pencil" aria-hidden /></button>}
      >
        <MenuChoices value={now.align} onChange={(align) => run().setTextAlign(align).run()} options={ALIGNMENTS} />
      </Menu>
      <Divider />
      <IconButton icon={FileUp} label="Insert a file" onClick={onInsertFile} />
      <Menu
        tooltip="More formatting" onClosed={backToText}
        trigger={<button type="button" aria-label="More formatting" className={cn(MENU_BUTTON, 'size-9 justify-center')}><Ellipsis size={18} aria-hidden /></button>}
      >
        <MenuItem icon={Strikethrough} shortcut="Ctrl+Shift+S" onSelect={() => run().toggleStrike().run()}>Strikethrough</MenuItem>
        <MenuItem icon={Code} shortcut="Ctrl+E" onSelect={() => run().toggleCode().run()}>Code</MenuItem>
        <MenuItem icon={Minus} onSelect={() => run().setHorizontalRule().run()}>Dividing line</MenuItem>
        <MenuLine />
        <MenuItem icon={RemoveFormatting} shortcut={'Ctrl+\\'} onSelect={() => clearFormatting(editor)}>Clear formatting</MenuItem>
      </Menu>
    </div>
  );
}
