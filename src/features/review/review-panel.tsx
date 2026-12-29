'use client';

import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Check, CheckCheck, MessageSquarePlus, MessageSquareText, Pencil, Reply, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Notice } from '@/components/notice';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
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
    <li ref={element} onClick={() => onActivate(id)} className={cn('rounded-control border bg-page p-3.5 transition', active ? 'border-green shadow-page ring-3 ring-green/12' : 'border-rule hover:border-pencil/35')}>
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
      <div className="flex items-center justify-between gap-2 border-b border-rule px-4 pb-3">
        <Segmented
          label="Show" value={showDone ? 'done' : 'open'} onChange={(value) => setShowDone(value === 'done')}
          options={[{ value: 'open', label: `Open (${openThreads.length + pending.length})` }, { value: 'done', label: `Done (${doneCount})` }]}
        />
        {!draft && !showDone && (
          <Button variant="quiet" className="px-3" onClick={() => onDraft({ kind: 'comment', anchor: null, text: '' })}>
            <MessageSquarePlus size={16} aria-hidden /> Add comment
          </Button>
        )}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {draft && (
          <div className="rounded-control border border-green bg-page p-3.5 shadow-page ring-3 ring-green/12">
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
          : comments.isPending || suggestions.isPending ? <div role="status" aria-label="Loading comments" className="space-y-3"><Skeleton className="h-28" /><Skeleton className="h-20" /></div>
          : shownThreads.length + shownProposals.length === 0 && !draft && (
            <div className="px-2 py-10">
              {showDone
                ? <Notice icon={CheckCheck} title="Nothing here yet" text="Resolved comments and decided suggestions are kept here." />
                : <Notice icon={MessageSquareText} title="Nothing to review" text="Select text in the document to comment on it or suggest a change." />}
            </div>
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
  <p className="mb-2.5 line-clamp-3 border-l-3 border-marker pl-2.5 font-page text-sm text-pencil">{text}</p>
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
        <div className="mt-3 flex gap-2">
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
  const [deleting, setDeleting] = useState(false);
  const path = `/api/comments/${thread.id}`;
  const mine = thread.author.id === userId;
  const mayResolve = mine || can(role, 'resolveAnyComment');
  return (
    <>
      <Byline person={thread.author} time={thread.createdAt} note={thread.edited ? ', edited' : ''}>
        {mine && !thread.resolved && <IconButton icon={Pencil} label="Edit comment" className="size-8" onClick={() => setMode('edit')} />}
        {(mine || role === 'owner') && <IconButton icon={Trash2} label="Delete comment" className="size-8" onClick={() => setDeleting(true)} />}
      </Byline>
      {deleting && (
        <ConfirmDialog
          open onOpenChange={setDeleting} danger title="Delete this comment?" confirmLabel="Delete"
          description={thread.replies.length > 0 ? 'Its replies are deleted with it. This can’t be undone.' : 'This can’t be undone.'}
          onConfirm={async () => { await api(path, { method: 'DELETE' }); await refresh(); }}
        />
      )}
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
        <ul className="mt-3 space-y-3 border-l-2 border-rule pl-3">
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
        <div className="mt-2 -mb-1 -ml-2 flex gap-0.5">
          {!thread.resolved && <Button variant="quiet" className="min-h-9 px-2.5" onClick={() => setMode('reply')}><Reply size={15} aria-hidden /> Reply</Button>}
          {mayResolve && (
            <Button variant="quiet" className="min-h-9 px-2.5" onClick={() => void attempt(() => api(path, { method: 'PATCH', json: { resolved: !thread.resolved } }))}>
              {thread.resolved ? <><RotateCcw size={15} aria-hidden /> Reopen</> : <><Check size={15} aria-hidden /> Resolve</>}
            </Button>
          )}
        </div>
      )}
    </>
  );
}
