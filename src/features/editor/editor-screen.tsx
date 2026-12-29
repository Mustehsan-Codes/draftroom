'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Extension } from '@tiptap/core';
import { Collaboration } from '@tiptap/extension-collaboration';
import { CollaborationCaret } from '@tiptap/extension-collaboration-caret';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { ArrowLeft, Eye, History, MessageSquareText, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { ExportMenu } from '@/features/files/export-menu';
import { useReview } from '@/features/review/queries';
import { ReviewPanel, type Draft } from '@/features/review/review-panel';
import { ShareDialog } from '@/features/sharing/share-dialog';
import { HistoryPanel } from '@/features/versions/history-panel';
import { api } from '@/lib/api';
import { fromBase64 } from '@/lib/base64';
import { cn } from '@/lib/cn';
import { anchorAt } from '@/shared/anchors';
import type { DocumentDetail, PersonWithEmail } from '@/shared/contracts';
import { documentExtensions, TEXT_FIELD } from '@/shared/editor-schema';
import { can } from '@/shared/policy';
import { PRODUCT } from '@/shared/product';
import { DocumentSession, httpTransport, type SessionState } from './document-session';
import { PeopleHere } from './people-here';
import { rangeOf, ReviewMarks, showMarks, textSource, type ReviewMark } from './review-marks';
import { SaveStatus } from './save-status';
import { SelectionToolbar } from './selection-toolbar';
import { TitleField } from './title-field';
import { clearFormatting, Toolbar } from './toolbar';

interface EditorScreenProps {
  user: PersonWithEmail;
  document: DocumentDetail;
  seq: number;
  /** The shared text when the page was opened, base64-encoded. */
  update: string;
}

const ClearFormattingShortcut = Extension.create({
  name: 'clearFormattingShortcut',
  addKeyboardShortcuts() {
    return { 'Mod-\\': () => clearFormatting(this.editor as Editor) };
  },
});

export function EditorScreen({ user, document: initial, seq, update }: EditorScreenProps) {
  const { id } = initial;
  const client = useQueryClient();
  const [session] = useState(() => new DocumentSession({
    update: fromBase64(update),
    seq,
    role: initial.role,
    savedAt: initial.updatedAt,
    transport: httpTransport(id),
    onChanged: () => void client.invalidateQueries({ queryKey: ['document', id] }),
  }));
  useEffect(() => {
    session.start();
    return () => session.stop();
  }, [session]);
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { data: detail } = useQuery({
    queryKey: ['document', id, 'detail'],
    queryFn: () => api<DocumentDetail>(`/api/documents/${id}?content=0`),
    initialData: initial,
    enabled: state.role !== null,
  });

  const canEdit = can(state.role, 'edit') && !state.refused;
  const canComment = can(state.role, 'comment');
  const [panel, setPanel] = useState<'review' | 'history' | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const editor = useEditor({
    extensions: [
      ...documentExtensions,
      Collaboration.configure({ document: session.doc, field: TEXT_FIELD }),
      CollaborationCaret.configure({ provider: session, user: { name: user.name, color: user.color } }),
      Placeholder.configure({ placeholder: 'Start writing…' }),
      ClearFormattingShortcut,
      ReviewMarks.configure({
        onOpen: (markId) => {
          setActiveId(markId);
          setPanel('review');
        },
      }),
    ],
    editable: canEdit,
    editorProps: { attributes: { class: 'document min-h-[60dvh]', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document text' } },
    shouldRerenderOnTransaction: false,
    // Safe because this screen is only ever rendered in a browser (see editor-loader).
    immediatelyRender: true,
  }, [session]);

  useEffect(() => {
    editor.setEditable(canEdit, false);
  }, [editor, canEdit]);

  useEffect(() => {
    document.title = `${detail.title} · ${PRODUCT.name}`;
  }, [detail.title]);

  const { comments, suggestions } = useReview(id, canComment);
  const marks = useMemo<ReviewMark[]>(() => [
    ...(suggestions.data ?? []).filter(({ status }) => status === 'pending')
      .map(({ id: markId, anchor, originalText, suggestedText }) => ({ id: markId, anchor, suggestion: { originalText, suggestedText } })),
    ...(comments.data ?? []).flatMap(({ id: markId, anchor, resolved }) => (anchor && !resolved ? [{ id: markId, anchor }] : [])),
  ], [comments.data, suggestions.data]);
  useEffect(() => {
    editor.view.dispatch(showMarks(editor.state, canComment ? marks : [], activeId));
  }, [editor, marks, activeId, canComment]);

  /** Opens the review panel with the selected text attached to a new comment or suggestion. */
  const startDraft = (kind: Draft['kind']) => {
    const { from, to } = editor.state.selection;
    const source = textSource(editor.state);
    if (!source) return;
    setDraft({ kind, anchor: anchorAt(source, from, to), text: editor.state.doc.textBetween(from, to, '\n', '\n') });
    setPanel('review');
  };

  const activate = (markId: string) => {
    setActiveId(markId);
    const mark = marks.find((candidate) => candidate.id === markId);
    const range = mark && rangeOf(editor.state, mark);
    if (!range) return;
    const { node } = editor.view.domAtPos(range.from);
    (node instanceof Element ? node : node.parentElement)?.scrollIntoView({ block: 'center' });
  };

  if (state.role === null) return <AccessRemoved title={detail.title} />;
  const openCount = marks.length;

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-rule bg-rail px-2 sm:px-3">
        <Link href="/documents" aria-label="Back to documents" className="inline-grid size-9 shrink-0 place-items-center rounded-control hover:bg-ink/7">
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-2">
          <TitleField documentId={id} title={detail.title} canRename={can(state.role, 'rename')} onRenamed={() => void client.invalidateQueries({ queryKey: ['document', id] })} />
          {can(initial.role, 'edit') || canEdit
            ? <div className="min-w-0 px-2 sm:px-0"><SaveStatus session={state} onRetry={session.retry} /></div>
            : null}
        </div>
        <PeopleHere tabs={state.people} userId={user.id} />
        <ExportMenu documentId={id} attachments={detail.attachments} beforeExport={session.retry} />
        {can(state.role, 'viewHistory') && (
          <IconButton icon={History} label="Version history" pressed={panel === 'history'} onClick={() => setPanel(panel === 'history' ? null : 'history')} />
        )}
        {canComment && (
          <span className="relative">
            <IconButton icon={MessageSquareText} label={openCount > 0 ? `Review, ${openCount} open` : 'Review'} pressed={panel === 'review'} onClick={() => setPanel(panel === 'review' ? null : 'review')} />
            {openCount > 0 && <span aria-hidden className="pointer-events-none absolute top-0 right-0 grid min-w-4.5 place-items-center rounded-full bg-marker px-1 text-[0.6875rem] font-bold text-ink">{openCount}</span>}
          </span>
        )}
        <Button variant="primary" onClick={() => setSharing(true)}><UserPlus size={17} aria-hidden /><span className="hidden sm:inline">Share</span><span className="sr-only sm:hidden">Share</span></Button>
      </header>

      {canEdit
        ? <div className="shrink-0 border-b border-rule bg-rail"><Toolbar editor={editor} /></div>
        : <ReadOnlyNote refused={state.refused} canComment={canComment} />}

      <div className="flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto scroll-smooth">
          <div className="mx-auto my-0 min-h-full max-w-[760px] bg-page px-5 py-8 sm:my-8 sm:min-h-[80dvh] sm:rounded-sm sm:px-14 sm:py-14 sm:shadow-page">
            <EditorContent editor={editor} />
          </div>
        </main>
        {panel && (
          <SidePanel title={panel === 'review' ? 'Review' : 'Version history'} onClose={() => setPanel(null)}>
            {panel === 'review' && canComment && (
              <ReviewPanel
                documentId={id} userId={user.id} role={state.role} comments={comments} suggestions={suggestions}
                draft={draft} onDraft={setDraft} activeId={activeId} onActivate={activate}
              />
            )}
            {panel === 'history' && can(state.role, 'viewHistory') && (
              <HistoryPanel documentId={id} canRestore={can(state.role, 'restoreVersion')} beforeSave={session.settle} />
            )}
          </SidePanel>
        )}
      </div>

      <StatusBar editor={editor} live={state.live} />
      {canComment && <SelectionToolbar editor={editor} canEdit={canEdit} onComment={() => startDraft('comment')} onSuggest={() => startDraft('suggestion')} />}
      {sharing && <ShareDialog document={{ id, title: detail.title, role: state.role }} userId={user.id} onClose={() => setSharing(false)} />}
    </div>
  );
}

/** Beside the page on wide screens, over the bottom of it on narrow ones. */
function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside
      aria-label={title}
      className="fixed inset-x-0 bottom-0 z-20 flex h-[62dvh] flex-col rounded-t-panel border-t border-rule bg-rail shadow-float lg:static lg:h-auto lg:w-88 lg:shrink-0 lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-rule py-1.5 pr-1.5 pl-4">
        <h2 className="font-semibold">{title}</h2>
        <IconButton icon={X} label={`Close ${title.toLowerCase()}`} onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </aside>
  );
}

function ReadOnlyNote({ refused, canComment }: { refused: boolean; canComment: boolean }) {
  return (
    <p className="flex shrink-0 flex-wrap items-center gap-2 border-b border-rule bg-green-wash px-4 py-2 text-sm text-green-deep" role="status">
      <Eye size={16} aria-hidden />
      {refused ? 'Your role changed, so your last changes weren’t saved.'
        : canComment ? 'You can comment and suggest changes. Select some text to start.'
        : 'You can read and export this document.'}
      {refused && <button type="button" className="font-semibold underline underline-offset-2" onClick={() => window.location.reload()}>Reload</button>}
    </p>
  );
}

const LIVE_LABELS: Record<SessionState['live'], string> = { connecting: 'Connecting…', live: 'Live', reconnecting: 'Reconnecting…' };

function StatusBar({ editor, live }: { editor: Editor; live: SessionState['live'] }) {
  const { words, characters } = useEditorState({
    editor,
    selector: ({ editor: { state: { doc } } }) => ({
      words: doc.textBetween(0, doc.content.size, ' ', ' ').split(/\s+/).filter(Boolean).length,
      characters: doc.textBetween(0, doc.content.size, '', ' ').length,
    }),
  });
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between gap-4 border-t border-rule bg-rail px-4 text-xs text-pencil">
      <span>{words.toLocaleString()} {words === 1 ? 'word' : 'words'} · {characters.toLocaleString()} {characters === 1 ? 'character' : 'characters'}</span>
      <span className="flex items-center gap-1.5" role="status" data-live={live}>
        <span aria-hidden className={cn('size-2 rounded-full', live === 'live' ? 'bg-green' : 'bg-marker-deep')} /> {LIVE_LABELS[live]}
      </span>
    </footer>
  );
}

function AccessRemoved({ title }: { title: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">You no longer have access</h1>
      <p className="mt-2 text-pencil">“{title}” was moved to Trash, or its owner stopped sharing it with you.</p>
      <Link href="/documents" className="mt-6 font-medium text-green underline underline-offset-2">Go to your documents</Link>
    </main>
  );
}
