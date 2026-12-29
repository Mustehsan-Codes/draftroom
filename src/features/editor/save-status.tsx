import { CloudCheck, CloudOff, LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatClock } from '@/lib/format';
import type { SessionState } from './document-session';

const LINE = 'inline-flex min-w-0 max-w-full items-center gap-1.5 text-sm';

function Problem({ icon: Icon, tone, state, title, onRetry, children }: {
  icon: LucideIcon; tone: string; state: string; title?: string; onRetry: () => void; children: string;
}) {
  return (
    <span className={cn(LINE, 'min-h-7 rounded-full px-3 font-medium', tone)} role="alert" data-save={state} title={title}>
      <Icon size={15} className="shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
      <button type="button" onClick={onRetry} className="shrink-0 rounded-sm font-semibold underline underline-offset-2">Retry</button>
    </span>
  );
}

/** "Saved" appears only after the server has confirmed it stored the last edit. */
export function SaveStatus({ session: { save, savedAt, problem }, onRetry }: { session: SessionState; onRetry: () => void }) {
  switch (save) {
    case 'saved':
      return <span className={cn(LINE, 'text-pencil')} data-save="saved"><CloudCheck size={16} className="shrink-0 text-green" aria-hidden /><span className="truncate">Saved {formatClock(savedAt)}</span></span>;
    case 'unsaved': case 'saving':
      return <span className={cn(LINE, 'text-pencil')} data-save="saving"><LoaderCircle size={15} className="shrink-0 animate-spin" aria-hidden /> Saving…</span>;
    case 'offline':
      return <Problem icon={CloudOff} tone="bg-marker/45 text-[#5c4400]" state="offline" onRetry={onRetry}>Offline. Your changes are kept here.</Problem>;
    case 'failed':
      return <Problem icon={TriangleAlert} tone="bg-red-wash text-red" state="failed" title={problem ?? undefined} onRetry={onRetry}>{problem ?? 'Not saved yet.'}</Problem>;
  }
}
