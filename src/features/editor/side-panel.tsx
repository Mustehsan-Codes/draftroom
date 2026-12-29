'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/icon-button';

export type Panel = 'review' | 'history';

/** Beside the page when there is room for both, over its edge on tablets, and a sheet from the bottom on phones. */
export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside
      aria-label={title}
      className="fixed inset-x-0 bottom-0 z-20 flex h-[64dvh] animate-appear flex-col overflow-hidden rounded-t-dialog border border-rule bg-page shadow-float sm:inset-x-auto sm:top-32 sm:right-3 sm:bottom-11 sm:h-auto sm:w-92 sm:rounded-panel xl:static xl:mr-4 xl:shrink-0 xl:shadow-raised"
    >
      <div className="flex items-center justify-between py-2 pr-2 pl-5">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        <IconButton icon={X} label={`Close ${title.toLowerCase()}`} onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </aside>
  );
}
