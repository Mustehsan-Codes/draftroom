'use client';

import { FilePlus2, FileUp, LayoutGrid, List, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { inputStyle } from '@/components/ui/field';
import { ImportDialog } from '@/features/files/import-dialog';
import { ShareDialog } from '@/features/sharing/share-dialog';
import { messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { DocumentSummary, DocumentView, PersonWithEmail } from '@/shared/contracts';
import { DocumentCard, DocumentRow, type DocumentAction } from './document-item';
import {
  createDocument, deleteForever, duplicateDocument, leaveDocument, restoreDocument, trashDocument, useDocuments, useRefreshDocuments,
} from './queries';
import { RenameDialog } from './rename-dialog';
import { Sidebar, VIEW_TITLES } from './sidebar';

type Layout = 'grid' | 'list';
const LAYOUT_KEY = 'draftroom:layout';

function useLayout(): [Layout, (layout: Layout) => void] {
  const [layout, setLayout] = useState<Layout>('grid');
  useEffect(() => {
    // Read after the first paint: the server can't know this browser's choice.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(LAYOUT_KEY) === 'list') setLayout('list');
  }, []);
  return [layout, (next) => {
    setLayout(next);
    localStorage.setItem(LAYOUT_KEY, next);
  }];
}

/** The value once it has stopped changing, so typing doesn't send a request per letter. */
function useSettled(value: string, delay = 250): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

type OpenDialog = { kind: 'rename' | 'share' | 'delete' | 'leave'; document: DocumentSummary };

export function Dashboard({ user, view }: { user: PersonWithEmail; view: DocumentView }) {
  const router = useRouter();
  const refresh = useRefreshDocuments();
  const [layout, setLayout] = useLayout();
  const [query, setQuery] = useState('');
  const search = useSettled(query.trim());
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const list = useDocuments(view, search);
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];

  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      toast.error(messageOf(error));
    }
    await refresh();
  };

  const create = async () => {
    setCreating(true);
    try {
      router.push(`/documents/${(await createDocument()).id}`);
    } catch (error) {
      toast.error(messageOf(error));
      setCreating(false);
    }
  };

  const act = (document: DocumentSummary) => (action: DocumentAction) => {
    const { id, title } = document;
    switch (action) {
      case 'open': return router.push(`/documents/${id}`);
      case 'rename': case 'share': case 'delete': case 'leave': return setDialog({ kind: action, document });
      case 'duplicate': return void attempt(async () => {
        const copy = await duplicateDocument(id);
        toast.success(`Copied “${title}”`, { action: { label: 'Open copy', onClick: () => router.push(`/documents/${copy.id}`) } });
      });
      case 'trash': return void attempt(async () => {
        await trashDocument(id);
        toast.success(`Moved “${title}” to Trash`, { action: { label: 'Undo', onClick: () => void attempt(() => restoreDocument(id)) } });
      });
      case 'restore': return void attempt(async () => {
        await restoreDocument(id);
        toast.success(`Restored “${title}”`);
      });
    }
  };

  const createButton = <Button variant="primary" busy={creating} onClick={() => void create()}>{!creating && <FilePlus2 size={17} aria-hidden />} New document</Button>;
  const importButton = <Button onClick={() => setImporting(true)}><FileUp size={17} aria-hidden /> Import</Button>;

  return (
    <div className="min-h-dvh md:flex">
      <Sidebar user={user} view={view} />
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-6 sm:px-8 md:py-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-semibold tracking-tight">{VIEW_TITLES[view]}</h1>
          {importButton}
          {createButton}
        </div>
        <div className="mt-5 flex items-center gap-2">
          <div className="relative max-w-md flex-1">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-pencil" aria-hidden />
            <input
              type="search" aria-label="Search documents" placeholder="Search titles and text" value={query}
              onChange={(event) => setQuery(event.target.value)} className={cn(inputStyle, 'pl-9')}
            />
          </div>
          <div className="ml-auto flex" role="group" aria-label="Layout">
            <IconButton icon={LayoutGrid} label="Grid" pressed={layout === 'grid'} onClick={() => setLayout('grid')} />
            <IconButton icon={List} label="List" pressed={layout === 'list'} onClick={() => setLayout('list')} />
          </div>
        </div>

        <div className="mt-6" aria-busy={list.isFetching}>
          {list.isPending ? <Loading layout={layout} />
            : list.isError ? (
              <Message title="Your documents didn’t load" text={messageOf(list.error)}>
                <Button onClick={() => void list.refetch()}>Try again</Button>
              </Message>
            )
            : items.length === 0 ? (
              <Empty view={view} search={search} onClear={() => setQuery('')}>{importButton}{createButton}</Empty>
            )
            : (
              <ul className={layout === 'grid' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'divide-y divide-rule overflow-hidden rounded-panel border border-rule bg-page'}>
                {items.map((document) => {
                  const Item = layout === 'grid' ? DocumentCard : DocumentRow;
                  return <Item key={document.id} document={document} onAction={act(document)} />;
                })}
              </ul>
            )}
          {list.hasNextPage && (
            <div className="mt-6 text-center">
              <Button busy={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show more</Button>
            </div>
          )}
        </div>
      </main>

      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {dialog?.kind === 'rename' && <RenameDialog document={dialog.document} onClose={() => setDialog(null)} onRenamed={() => void refresh()} />}
      {dialog?.kind === 'share' && (
        <ShareDialog document={dialog.document} userId={user.id} onClose={() => { setDialog(null); void refresh(); }} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          open onOpenChange={() => setDialog(null)} danger title="Delete forever?" confirmLabel="Delete forever"
          description={`“${dialog.document.title}”, its comments and its history will be gone for everyone. This can’t be undone.`}
          onConfirm={async () => { await deleteForever(dialog.document.id); await refresh(); }}
        />
      )}
      {dialog?.kind === 'leave' && (
        <ConfirmDialog
          open onOpenChange={() => setDialog(null)} danger title="Remove from my documents?" confirmLabel="Remove"
          description={`You will lose access to “${dialog.document.title}” until ${dialog.document.owner.name} shares it again.`}
          onConfirm={async () => { await leaveDocument(dialog.document.id, user.id); await refresh(); }}
        />
      )}
    </div>
  );
}

function Loading({ layout }: { layout: Layout }) {
  return (
    <div role="status" aria-label="Loading documents" className={layout === 'grid' ? 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2'}>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className={cn('animate-pulse rounded-panel bg-ink/7', layout === 'grid' ? 'h-56' : 'h-14')} />
      ))}
    </div>
  );
}

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-pencil">{text}</p>
      <div className="mt-5 flex justify-center gap-2">{children}</div>
    </div>
  );
}

function Empty({ view, search, onClear, children }: { view: DocumentView; search: string; onClear: () => void; children: ReactNode }) {
  if (search) {
    return (
      <Message title="No matches" text={`Nothing in ${VIEW_TITLES[view]} contains “${search}”.`}>
        <Button onClick={onClear}>Clear search</Button>
      </Message>
    );
  }
  if (view === 'trash') return <Message title="Trash is empty" text="Documents you delete wait here until you delete them forever." />;
  if (view === 'shared') return <Message title="Nothing shared with you yet" text="When someone shares a document with you, it appears here." />;
  return (
    <Message title="No documents yet" text="Start with a blank page, or import a Word, Markdown or text file.">{children}</Message>
  );
}
