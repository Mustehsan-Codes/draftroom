'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Extension } from '@tiptap/core';
import { Collaboration } from '@tiptap/extension-collaboration';
import { CollaborationCaret } from '@tiptap/extension-collaboration-caret';
import { Placeholder } from '@tiptap/extensions';
import { useEditor, type Editor } from '@tiptap/react';
import { Eye, Lock, MessageSquareText, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { NoticePage } from '@/components/notice';
import { linkButton } from '@/components/ui/button';
import { useReview } from '@/features/review/queries';
import { ReviewPanel, type Draft } from '@/features/review/review-panel';
import { ImportDialog } from '@/features/files/import-dialog';
import { ShareDialog } from '@/features/sharing/share-dialog';
import { HistoryPanel } from '@/features/versions/history-panel';
import { api } from '@/lib/api';
import { fromBase64 } from '@/lib/base64';
import { anchorAt } from '@/shared/anchors';
import type { DocumentDetail, PersonWithEmail } from '@/shared/contracts';
import { documentExtensions, TEXT_FIELD } from '@/shared/editor-schema';
import { can } from '@/shared/policy';
import { PRODUCT } from '@/shared/product';
import { DocumentSession, httpTransport } from './document-session';
import { EditorHeader } from './editor-header';
import { Pages, type Place } from './pages';
import { rangeOf, ReviewMarks, showMarks, textSource, type ReviewMark } from './review-marks';
import { SelectionToolbar } from './selection-toolbar';
import { SidePanel, type Panel } from './side-panel';
import { StatusBar } from './status-bar';
import { clearFormatting, insertBelow, Toolbar } from './toolbar';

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
  // Documents fetched ahead of a click are out of date once this one was edited.
  const router = useRouter();
  useEffect(() => () => router.refresh(), [router]);
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const { data: detail } = useQuery({
    queryKey: ['document', id, 'detail'],
    queryFn: () => api<DocumentDetail>(`/api/documents/${id}?content=0`),
    initialData: initial,
    enabled: state.role !== null,
  });

  const canEdit = can(state.role, 'edit') && !state.refused;
  const canComment = can(state.role, 'comment');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);

  const editor = useEditor({
    extensions: [
      ...documentExtensions,
      Collaboration.configure({ document: session.doc, field: TEXT_FIELD }),
      CollaborationCaret.configure({ provider: session, user: { name: user.name, color: user.color } }),
      Placeholder.configure({ placeholder: canEdit ? 'Start writing…' : 'Nothing has been written here yet.' }),
      ClearFormattingShortcut,
      ReviewMarks.configure({
        onOpen: (markId) => {
          setActiveId(markId);
          setPanel('review');
        },
      }),
    ],
    editable: canEdit,
    editorProps: { attributes: { class: 'document min-h-(--text-height,55dvh)', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document text' } },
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

  return (
    <div className="flex h-dvh flex-col max-sm:bg-page">
      <EditorHeader
        user={user} document={detail} role={state.role} session={state} showSaving={can(initial.role, 'edit') || canEdit} openCount={marks.length}
        panel={panel} onPanel={setPanel} onShare={() => setSharing(true)} onRetry={session.retry} settle={session.settle}
        onRenamed={() => void client.invalidateQueries({ queryKey: ['document', id] })}
      />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mx-2 flex shrink-0 justify-center sm:mx-4">
            {canEdit ? <Toolbar editor={editor} onInsertFile={() => setInserting(true)} /> : <ReadOnlyNote refused={state.refused} canComment={canComment} />}
          </div>
          <Pages editor={editor} onPlace={setPlace} />
        </div>
        {panel === 'review' && canComment && (
          <SidePanel title="Review" onClose={() => setPanel(null)}>
            <ReviewPanel
              documentId={id} userId={user.id} role={state.role} comments={comments} suggestions={suggestions}
              draft={draft} onDraft={setDraft} activeId={activeId} onActivate={activate}
            />
          </SidePanel>
        )}
        {panel === 'history' && can(state.role, 'viewHistory') && (
          <SidePanel title="Version history" onClose={() => setPanel(null)}>
            <HistoryPanel documentId={id} canRestore={can(state.role, 'restoreVersion')} beforeSave={session.settle} />
          </SidePanel>
        )}
      </div>

      <StatusBar editor={editor} live={state.live} place={place} />
      {canComment && <SelectionToolbar editor={editor} canEdit={canEdit} onComment={() => startDraft('comment')} onSuggest={() => startDraft('suggestion')} />}
      {inserting && canEdit && (
        <ImportDialog
          onClose={() => setInserting(false)}
          into={{
            documentId: id,
            onContent: (content) => {
              insertBelow(editor, content.content ?? []);
              void client.invalidateQueries({ queryKey: ['document', id, 'detail'] });
            },
          }}
        />
      )}
      {sharing && <ShareDialog document={{ id, title: detail.title, role: state.role }} userId={user.id} onClose={() => setSharing(false)} />}
    </div>
  );
}

function ReadOnlyNote({ refused, canComment }: { refused: boolean; canComment: boolean }) {
  const Icon = refused ? TriangleAlert : canComment ? MessageSquareText : Eye;
  return (
    <p className="flex min-h-11 items-center gap-2.5 rounded-panel bg-green-wash px-4 py-2 text-sm text-green-deep" role="status">
      <Icon size={17} className="shrink-0" aria-hidden />
      <span>
        {refused ? 'Your role changed, so your last changes weren’t saved.'
          : canComment ? 'You can comment and suggest changes. Select some text to start.'
          : 'You can read and export this document.'}
      </span>
      {refused && <button type="button" className="rounded-sm font-semibold underline underline-offset-2" onClick={() => window.location.reload()}>Reload</button>}
    </p>
  );
}

function AccessRemoved({ title }: { title: string }) {
  return (
    <NoticePage icon={Lock} title="You no longer have access" text={`“${title}” was moved to Trash, or its owner stopped sharing it with you.`}>
      <Link href="/documents" className={linkButton}>Go to your documents</Link>
    </NoticePage>
  );
}
