'use client';

import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Check, MessageSquareText, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { api, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatFull, formatRecent } from '@/lib/format';
import type { Anchor } from '@/shared/anchors';
import type { CommentThread, Person, Suggestion } from '@/shared/contracts';
import { can, type Role } from '@/shared/policy';
import { LIMITS } from '@/shared/product';
import { Composer } from './composer';

export interface Draft {
  kind: 'comment' | 'suggestion';
  anchor: Anchor | null;
  text: string;
}

interface ReviewPanelProps {
  documentId: string;
  userId: string;
  role: Role;
  comments: UseQueryResult<CommentThread[]>;
  suggestions: UseQueryResult<Suggestion[]>;
  draft: Draft | null;
  activeId: string | null;
  onDraft: (draft: Draft | null) => void;
  onActivate: (id: string) => void;
}

function Byline({ person, time, note, children }: { person: Person; time: string; note?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar name={person.name} color={person.color} size={26} />
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="font-medium">{person.name}</span>{' '}
        <time className="text-pencil" dateTime={time} title={formatFull(time)}>{formatRecent(time)}{note}</time>
      </p>
      {children}
    </div>
  );
}

/** Scrolls into view and is outlined when its text is clicked in the document. */
function Card({ id, active, onActivate, children }: { id: string; active: boolean; onActivate: (id: string) => void; children: ReactNode }) {
  const element = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) element.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  return (
    <li ref={element} onClick={() => onActivate(id)} className={cn('rounded-panel border bg-page p-3', active ? 'border-green shadow-page' : 'border-rule')}>
      {children}
    </li>
  );
}

export function ReviewPanel({ documentId, userId, role, comments, suggestions, draft, activeId, onDraft, onActivate }: ReviewPanelProps) {
  const client = useQueryClient();
  const [showDone, setShowDone] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: ['document', documentId] });
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      toast.error(messageOf(error));
    }
    await refresh();
  };

  const threads = comments.data ?? [];
  const proposals = suggestions.data ?? [];
  const openThreads = threads.filter((thread) => !thread.resolved);
  const pending = proposals.filter((suggestion) => suggestion.status === 'pending');
  const doneCount = threads.length - openThreads.length + proposals.length - pending.length;
  const shownThreads = showDone ? threads.filter((thread) => thread.resolved) : openThreads;
  const shownProposals = showDone ? proposals.filter((suggestion) => suggestion.status !== 'pending') : pending;
  const failed = comments.error ?? suggestions.error;

  const submitDraft = async ({ kind, anchor, text }: Draft, written: string) => {
    if (kind === 'comment') await api(`/api/documents/${documentId}/comments`, { json: { body: written, anchor, quotedText: text || null } });
    else await api(`/api/documents/${documentId}/suggestions`, { json: { anchor, originalText: text, suggestedText: written } });
    onDraft(null);
    setShowDone(false);
    await refresh();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-rule px-3 py-2" role="group" aria-label="Show">
        {[false, true].map((done) => (
          <button
            key={String(done)} type="button" aria-pressed={showDone === done} onClick={() => setShowDone(done)}
            className={cn('min-h-9 rounded-control px-3 text-sm', showDone === done ? 'bg-green-wash font-semibold text-green-deep' : 'hover:bg-ink/7')}
          >
            {done ? `Done (${doneCount})` : `Open (${openThreads.length + pending.length})`}
          </button>
        ))}
        {!draft && !showDone && (
          <Button variant="quiet" className="ml-auto" onClick={() => onDraft({ kind: 'comment', anchor: null, text: '' })}>
            <MessageSquareText size={16} aria-hidden /> Add comment
          </Button>
        )}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {draft && (
          <div className="rounded-panel border border-green bg-page p-3 shadow-page">
            {draft.text && <Quote text={draft.text} />}
            <Composer
              key={`${draft.kind}:${draft.text}`} autoFocus onCancel={() => onDraft(null)}
              label={draft.kind === 'comment' ? (draft.text ? 'Comment on this text' : 'Comment on the whole document') : 'Replace it with'}
              submitLabel={draft.kind === 'comment' ? 'Comment' : 'Suggest'}
              initial={draft.kind === 'suggestion' ? draft.text : ''} allowEmpty={draft.kind === 'suggestion'}
              maxLength={draft.kind === 'comment' ? LIMITS.comment : LIMITS.suggestion}
              onSubmit={(written) => submitDraft(draft, written)}
            />
          </div>
        )}
        {failed ? <p className="p-2 text-sm text-red">{messageOf(failed)}</p>
          : comments.isPending || suggestions.isPending ? <div className="h-24 animate-pulse rounded-panel bg-ink/7" role="status" aria-label="Loading comments" />
          : shownThreads.length + shownProposals.length === 0 && !draft && (
            <p className="px-2 py-8 text-center text-sm text-pencil">
              {showDone ? 'Resolved comments and decided suggestions appear here.' : 'Nothing to review. Select text in the document to comment on it or suggest a change.'}
            </p>
          )}
        <ul className="space-y-3">
          {shownProposals.map((suggestion) => (
            <Card key={suggestion.id} id={suggestion.id} active={activeId === suggestion.id} onActivate={onActivate}>
              <SuggestionCard
                suggestion={suggestion} userId={userId} role={role}
                onDecide={(decision) => attempt(() => api(`/api/suggestions/${suggestion.id}`, { method: 'PATCH', json: { decision } }))}
              />
            </Card>
          ))}
          {shownThreads.map((thread) => (
            <Card key={thread.id} id={thread.id} active={activeId === thread.id} onActivate={onActivate}>
              <Thread thread={thread} userId={userId} role={role} attempt={attempt} refresh={refresh} />
            </Card>
          ))}
        </ul>
      </div>
    </div>
  );
}

const Quote = ({ text }: { text: string }) => (
  <p className="mb-2 line-clamp-3 border-l-3 border-marker pl-2 font-page text-sm text-pencil">{text}</p>
);

function SuggestionCard({ suggestion, userId, role, onDecide }: {
  suggestion: Suggestion; userId: string; role: Role; onDecide: (decision: 'accepted' | 'rejected') => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const { author, originalText, suggestedText, status, createdAt, decided } = suggestion;
  const decide = async (decision: 'accepted' | 'rejected') => {
    setBusy(true);
    await onDecide(decision);
    setBusy(false);
  };
  return (
    <>
      <Byline person={author} time={createdAt} note=" · Suggestion" />
      <p className="mt-2 font-page text-sm wrap-anywhere">
        <del className="suggestion-old">{originalText}</del>{' '}
        {suggestedText ? <ins className="suggestion-new no-underline">{suggestedText}</ins> : <span className="text-pencil">(remove)</span>}
      </p>
      {decided && <p className="mt-2 text-sm text-pencil">{status === 'accepted' ? 'Accepted' : 'Rejected'} by {decided.by}, {formatRecent(decided.at).toLowerCase()}</p>}
      {status === 'pending' && (
        <div className="mt-2.5 flex gap-2">
          {can(role, 'decideSuggestion') ? (
            <>
              <Button variant="primary" disabled={busy} onClick={() => void decide('accepted')}><Check size={16} aria-hidden /> Accept</Button>
              <Button disabled={busy} onClick={() => void decide('rejected')}><X size={16} aria-hidden /> Reject</Button>
            </>
          ) : author.id === userId && <Button disabled={busy} onClick={() => void decide('rejected')}>Withdraw</Button>}
        </div>
      )}
    </>
  );
}

function Thread({ thread, userId, role, attempt, refresh }: {
  thread: CommentThread; userId: string; role: Role; attempt: (work: () => Promise<unknown>) => Promise<void>; refresh: () => Promise<unknown>;
}) {
  const [mode, setMode] = useState<'read' | 'reply' | 'edit'>('read');
  const path = `/api/comments/${thread.id}`;
  const mine = thread.author.id === userId;
  const mayResolve = mine || can(role, 'resolveAnyComment');
  return (
    <>
      <Byline person={thread.author} time={thread.createdAt} note={thread.edited ? ', edited' : ''}>
        {mine && !thread.resolved && <IconButton icon={Pencil} label="Edit comment" className="size-8" onClick={() => setMode('edit')} />}
        {(mine || role === 'owner') && <IconButton icon={Trash2} label="Delete comment" className="size-8" onClick={() => void attempt(() => api(path, { method: 'DELETE' }))} />}
      </Byline>
      <div className="mt-2">
        {thread.quotedText && <Quote text={thread.quotedText} />}
        {mode === 'edit' ? (
          <Composer
            label="Edit your comment" submitLabel="Save" initial={thread.body} maxLength={LIMITS.comment} autoFocus onCancel={() => setMode('read')}
            onSubmit={async (body) => { await api(path, { method: 'PATCH', json: { body } }); setMode('read'); await refresh(); }}
          />
        ) : <p className="text-sm whitespace-pre-wrap wrap-anywhere">{thread.body}</p>}
      </div>
      {thread.replies.length > 0 && (
        <ul className="mt-3 space-y-3 border-l border-rule pl-3">
          {thread.replies.map((reply) => (
            <li key={reply.id}>
              <Byline person={reply.author} time={reply.createdAt} />
              <p className="mt-1 text-sm whitespace-pre-wrap wrap-anywhere">{reply.body}</p>
            </li>
          ))}
        </ul>
      )}
      {thread.resolved && <p className="mt-2 text-sm text-pencil">Resolved by {thread.resolved.by}, {formatRecent(thread.resolved.at).toLowerCase()}</p>}
      {mode === 'reply' ? (
        <div className="mt-3">
          <Composer
            label="Reply" submitLabel="Reply" maxLength={LIMITS.comment} autoFocus onCancel={() => setMode('read')}
            onSubmit={async (body) => { await api(`${path}/replies`, { json: { body } }); setMode('read'); await refresh(); }}
          />
        </div>
      ) : mode === 'read' && (
        <div className="mt-2 -ml-2 flex gap-1">
          {!thread.resolved && <Button variant="quiet" onClick={() => setMode('reply')}>Reply</Button>}
          {mayResolve && (
            <Button variant="quiet" onClick={() => void attempt(() => api(path, { method: 'PATCH', json: { resolved: !thread.resolved } }))}>
              {thread.resolved ? <><RotateCcw size={15} aria-hidden /> Reopen</> : <><Check size={15} aria-hidden /> Resolve</>}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
