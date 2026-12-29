import { Check, CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react';
import { formatClock } from '@/lib/format';
import type { SessionState } from './document-session';

/** "Saved" appears only after the server has confirmed it stored the last edit. */
export function SaveStatus({ session: { save, savedAt, problem }, onRetry }: { session: SessionState; onRetry: () => void }) {
  const line = 'flex min-w-0 items-center gap-1.5 text-sm';
  switch (save) {
    case 'saved':
      return <span className={`${line} text-pencil`} data-save="saved"><Check size={15} aria-hidden /><span className="truncate">Saved {formatClock(savedAt)}</span></span>;
    case 'unsaved': case 'saving':
      return <span className={`${line} text-pencil`} data-save="saving"><LoaderCircle size={15} className="animate-spin" aria-hidden /> Saving…</span>;
    case 'offline': case 'failed':
      return (
        <span className={`${line} text-red`} role="alert" data-save={save}>
          {save === 'offline' ? <CloudOff size={15} className="shrink-0" aria-hidden /> : <TriangleAlert size={15} className="shrink-0" aria-hidden />}
          <span className="truncate" title={problem ?? undefined}>{save === 'offline' ? 'Offline. Your changes are kept here.' : problem}</span>
          <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline underline-offset-2">Retry</button>
        </span>
      );
  }
}
