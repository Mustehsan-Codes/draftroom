'use client';

import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import { Link2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/cn';
import { isSafeLink } from '@/shared/editor-schema';

/** Accepts what people usually type: "example.com" and "name@example.com" as well as full addresses. */
function completeLink(value: string): string {
  const link = value.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return link;
  return /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(link) ? `mailto:${link}` : `https://${link}`;
}

export function LinkControl({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState('');
  const [error, setError] = useState('');
  const current = useEditorState({ editor, selector: ({ editor: e }) => (e.getAttributes('link').href as string | undefined) ?? '' });

  const show = (next: boolean) => {
    if (next) {
      setHref((editor.getAttributes('link').href as string | undefined) ?? '');
      setError('');
    }
    setOpen(next);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.shiftKey || !editor.isFocused) return;
      event.preventDefault();
      setHref((editor.getAttributes('link').href as string | undefined) ?? '');
      setError('');
      setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const link = completeLink(href);
    if (!href.trim() || !isSafeLink(link) || !URL.canParse(link)) {
      setError('Enter a web or email address.');
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    // With nothing selected, the address itself becomes the text.
    if (editor.state.selection.empty && !current) chain.insertContent({ type: 'text', text: href.trim(), marks: [{ type: 'link', attrs: { href: link } }] }).run();
    else chain.setLink({ href: link }).run();
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Tooltip label="Link (Ctrl+K)">
        <Popover.Trigger
          aria-label="Link"
          className={cn('inline-grid size-9 shrink-0 place-items-center rounded-control transition-colors', current ? 'bg-green-wash text-green-deep' : 'hover:bg-ink/7 data-[state=open]:bg-ink/7')}
        >
          <Link2 size={18} aria-hidden />
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6} collisionPadding={8}
          // Back to the text, not to the button, so typing continues where it was.
          onCloseAutoFocus={(event) => { event.preventDefault(); editor.view.focus(); }}
          className="z-50 w-84 animate-appear rounded-panel border border-rule bg-page p-4 shadow-float"
        >
          <form onSubmit={apply}>
            <Field label="Link address" value={href} placeholder="https://" error={error || undefined} onChange={(event) => setHref(event.target.value)} />
            <div className="mt-3 flex justify-end gap-2">
              {current && (
                <Button onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setOpen(false); }}>Remove link</Button>
              )}
              <Button type="submit" variant="primary">{current ? 'Update' : 'Add link'}</Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
