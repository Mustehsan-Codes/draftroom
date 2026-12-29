'use client';

import { useEditorState, type Editor } from '@tiptap/react';
import { cn } from '@/lib/cn';
import type { SessionState } from './document-session';
import type { Place } from './pages';

const LABELS: Record<SessionState['live'], string> = { connecting: 'Connecting…', live: 'Live', reconnecting: 'Reconnecting…' };

const amount = (count: number, one: string) => `${count.toLocaleString()} ${count === 1 ? one : `${one}s`}`;

export function StatusBar({ editor, live, place }: { editor: Editor; live: SessionState['live']; place: Place | null }) {
  const { words, characters } = useEditorState({
    editor,
    selector: ({ editor: { state: { doc } } }) => ({
      words: doc.textBetween(0, doc.content.size, ' ', ' ').split(/\s+/).filter(Boolean).length,
      characters: doc.textBetween(0, doc.content.size, '', ' ').length,
    }),
  });
  return (
    <footer className="flex h-9 shrink-0 items-center justify-between gap-4 px-4 text-xs text-pencil sm:px-6">
      <span className="tabular-nums">{place && <span className="font-medium text-ink">Page {place.page} of {place.pages} · </span>}{amount(words, 'word')} · {amount(characters, 'character')}</span>
      <span className="flex items-center gap-1.5" role="status" data-live={live}>
        <span aria-hidden className={cn('size-2 rounded-full', live === 'live' ? 'bg-green' : 'animate-pulse bg-marker-deep')} /> {LABELS[live]}
      </span>
    </footer>
  );
}
