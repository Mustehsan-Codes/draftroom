'use client';

import { X, type LucideIcon } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { inputStyle } from './field';

interface SuggestProps<T> {
  id?: string;
  /** Names the field for people who can't see it. Leave out when there is a visible label for `id`. */
  label?: string;
  listLabel: string;
  placeholder: string;
  icon?: LucideIcon;
  query: string;
  onQuery: (query: string) => void;
  /** Undefined until the first answer arrives. */
  items: readonly T[] | undefined;
  error?: string;
  /** Shown when nothing matches. */
  empty: string;
  keyOf: (item: T) => string;
  isOff?: (item: T) => boolean;
  children: (item: T) => ReactNode;
  onPick: (item: T) => void;
  /** Also opens the list before anything is typed. */
  eager?: boolean;
  className?: string;
}

/** A search field that suggests while you type. Arrow keys move through the list, Enter picks, Escape closes it. */
export function Suggest<T>({
  id, label, listLabel, placeholder, icon: Icon, query, onQuery, items, error, empty, keyOf, isOff = () => false, children, onPick, eager = false, className,
}: SuggestProps<T>) {
  const listId = useId();
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [marked, setMarked] = useState<string | null>(null);
  const showing = open && (eager || query.trim() !== '');
  const choices = items?.filter((item) => !isOff(item)) ?? [];
  // A single match is marked from the start, so Enter picks it.
  const active = choices.find((item) => keyOf(item) === marked) ?? (query.trim() && choices.length === 1 ? choices[0] : undefined);

  const pick = (item: T) => {
    setOpen(false);
    setMarked(null);
    onPick(item);
  };
  const move = (step: 1 | -1) => {
    const from = active === undefined ? (step === 1 ? -1 : choices.length) : choices.indexOf(active);
    const next = choices[(from + step + choices.length) % choices.length];
    if (next !== undefined) setMarked(keyOf(next));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (showing) move(event.key === 'ArrowDown' ? 1 : -1);
      else setOpen(true);
    } else if (event.key === 'Enter' && showing) {
      event.preventDefault();
      if (active === undefined) setOpen(false);
      else pick(active);
    }
  };

  return (
    <Popover.Root open={showing} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <div ref={field} className={cn('relative min-w-0 flex-1', className)}>
          {Icon && <Icon size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-pencil" aria-hidden />}
          <input
            ref={input} id={id} type="text" inputMode="search" autoComplete="off" spellCheck={false} placeholder={placeholder} value={query}
            role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={showing} aria-controls={showing ? listId : undefined}
            aria-activedescendant={showing && active !== undefined ? `${listId}-${keyOf(active)}` : undefined}
            onChange={(event) => { onQuery(event.target.value); setMarked(null); setOpen(true); }}
            onClick={() => setOpen(true)} onKeyDown={onKeyDown}
            className={cn(inputStyle, query && 'pr-11', Icon && 'pl-10')}
          />
          {query && (
            <button
              type="button" aria-label="Clear search" onClick={() => { onQuery(''); setMarked(null); input.current?.focus(); }}
              className="absolute top-1/2 right-1 inline-grid size-9 -translate-y-1/2 place-items-center rounded-md text-pencil transition-colors hover:bg-ink/7 hover:text-ink"
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          role="presentation" align="start" sideOffset={6} collisionPadding={8}
          // The cursor stays in the field, and a click on the field doesn't count as a click outside the list.
          onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => { if (field.current?.contains(event.target as Node)) event.preventDefault(); }}
          // An open dialog would otherwise stop the list from scrolling.
          onWheel={(event) => event.stopPropagation()} onTouchMove={(event) => event.stopPropagation()}
          className="z-50 max-h-[min(22rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-72 animate-appear overflow-y-auto rounded-panel border border-rule bg-page p-1.5 shadow-float"
        >
          {error ? <p role="alert" className="px-3 py-2.5 text-sm text-red">{error}</p>
            : !items || items.length === 0 ? <p role="status" className="px-3 py-2.5 text-sm text-pencil">{items ? empty : 'Searching…'}</p>
            : (
              <ul id={listId} role="listbox" aria-label={listLabel}>
                {items.map((item) => {
                  const off = isOff(item);
                  return (
                    <li
                      key={keyOf(item)} id={`${listId}-${keyOf(item)}`} role="option" aria-selected={item === active} aria-disabled={off || undefined}
                      onPointerMove={() => { if (!off) setMarked(keyOf(item)); }}
                      onMouseDown={(event) => event.preventDefault()} onClick={() => { if (!off) pick(item); }}
                      className={cn('flex items-center gap-3 rounded-control px-3 py-2', off ? 'opacity-60' : 'cursor-pointer', item === active && 'bg-desk')}
                    >
                      {children(item)}
                    </li>
                  );
                })}
              </ul>
            )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Text in which the words that were searched for stand out. */
export function Found({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) return text;
  return text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((part, index) =>
    (index % 2 ? <mark key={index} className="rounded-xs bg-marker/70 text-inherit">{part}</mark> : part));
}
