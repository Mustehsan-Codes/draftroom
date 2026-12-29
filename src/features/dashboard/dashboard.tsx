'use client';

import { ArrowUpDown, CloudAlert, FileText, FileUp, LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Notice } from '@/components/notice';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Menu, MenuChoices, MenuNote } from '@/components/ui/menu';
import { Pagination } from '@/components/ui/pagination';
import { Segmented } from '@/components/ui/segmented';
import { Found, Suggest } from '@/components/ui/suggest';
import { usePreloadedEditor } from '@/features/editor/editor-loader';
import { ImportDialog } from '@/features/files/import-dialog';
import { ShareDialog } from '@/features/sharing/share-dialog';
import { messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatRecent } from '@/lib/format';
import { useSettled } from '@/lib/use-settled';
import type { DocumentSummary, PersonWithEmail } from '@/shared/contracts';
import { PAGE_SIZES, type DocumentSort, type DocumentView } from '@/shared/lists';
import type { DocumentAction } from './document-item';
import { DocumentList, EmptyList, LoadingList, type Layout } from './document-list';
import {
  createDocument, deleteForever, duplicateDocument, leaveDocument, restoreDocument, trashDocument, useDocuments, useRefreshDocuments,
} from './queries';
import { RenameDialog } from './rename-dialog';
import { Sidebar, VIEWS } from './sidebar';
import { useListState } from './use-list-state';

const LAYOUT_KEY = 'draftroom:layout';
/** How many documents the search field suggests. The list below it shows them all. */
const SUGGESTIONS = 6;
const LAYOUTS = [{ value: 'grid', label: 'Grid', icon: LayoutGrid }, { value: 'list', label: 'List', icon: List }] as const;
const SORTS: { value: DocumentSort; label: string }[] = [
  { value: 'edited', label: 'Last edited' },
  { value: 'created', label: 'Newest first' },
  { value: 'title', label: 'Title, A to Z' },
];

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

type OpenDialog = { kind: 'rename' | 'share' | 'delete' | 'leave'; document: DocumentSummary };

export function Dashboard({ user, view }: { user: PersonWithEmail; view: DocumentView }) {
  const router = useRouter();
  const refresh = useRefreshDocuments();
  const [layout, setLayout] = useLayout();
  const { search, sort, order, page, pageSize, change } = useListState();
  const [query, setQuery] = useState(search);
  const settled = useSettled(query.trim());
  useEffect(() => {
    if (settled !== search) change({ search: settled });
  }, [settled, search, change]);
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const list = useDocuments({ view, search, sort, order, page, pageSize });
  usePreloadedEditor(list.isSuccess);
  const items = list.data?.items ?? [];
  const matches = useDocuments({ view, search: settled, sort: 'match', order: 'desc', page: 1, pageSize: SUGGESTIONS }, settled !== '');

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

  const act = (document: DocumentSummary, action: DocumentAction) => {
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

  const sortLabel = SORTS.find((option) => option.value === sort)?.label;
  const createButton = (className?: string) => (
    <Button variant="primary" className={className} busy={creating} onClick={() => void create()}>{!creating && <Plus size={18} aria-hidden />} New document</Button>
  );
  const importButton = <Button onClick={() => setImporting(true)}><FileUp size={17} aria-hidden /> Import</Button>;

  return (
    <div className="min-h-dvh md:flex">
      <Sidebar user={user} view={view} />
      <main className="min-w-0 flex-1 px-4 pt-5 pb-44 sm:px-8 md:pt-9 md:pb-14 xl:px-12">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-start gap-2.5">
            <div className="mr-auto min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight">{VIEWS[view].title}</h1>
              <p className="mt-0.5 text-pencil">{VIEWS[view].text}</p>
            </div>
            {importButton}
            {/* Within thumb reach on phones, above the tab bar. */}
            {createButton('max-md:fixed max-md:right-4 max-md:bottom-22 max-md:z-20 max-md:min-h-13 max-md:rounded-panel max-md:px-5 max-md:shadow-float')}
          </div>

          <div className="mt-6 flex items-center gap-2.5">
            <Suggest
              label="Search documents" listLabel="Matching documents" placeholder="Search documents" icon={Search} className="max-w-md"
              query={query} onQuery={setQuery} items={matches.data?.items} error={matches.isError ? messageOf(matches.error) : undefined}
              empty="No document has all of these words." keyOf={(document) => document.id}
              // A document in Trash can't be opened, so it is shown in the list instead.
              onPick={(document) => { if (document.deletedAt) setQuery(document.title); else router.push(`/documents/${document.id}`); }}
            >
              {(document) => (
                <>
                  <FileText size={18} className="shrink-0 text-green" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium"><Found text={document.title} query={settled} /></span>
                    <span className="block truncate text-[0.8125rem] text-pencil">{document.role === 'owner' ? 'You' : document.owner.name} · {formatRecent(document.updatedAt)}</span>
                  </span>
                </>
              )}
            </Suggest>
            <div className="ml-auto flex items-center gap-1.5">
              <Menu
                trigger={
                  <Button variant="quiet" className="px-3 text-pencil" aria-label={`Sort by: ${sortLabel}`}>
                    <ArrowUpDown size={16} aria-hidden /><span className="hidden lg:inline">{sortLabel}</span>
                  </Button>
                }
              >
                <MenuNote>Sort by</MenuNote>
                <MenuChoices value={sort} onChange={(next) => change({ sort: next })} options={SORTS} />
              </Menu>
              <Segmented label="Layout" value={layout} onChange={setLayout} options={LAYOUTS} />
            </div>
          </div>

          <div className="mt-7" aria-busy={list.isFetching}>
            {list.isPending ? <LoadingList layout={layout} />
              : list.isError ? (
                <div className="py-14">
                  <Notice icon={CloudAlert} title="Your documents didn’t load" text={messageOf(list.error)}>
                    <Button onClick={() => void list.refetch()}>Try again</Button>
                  </Notice>
                </div>
              )
              : items.length === 0 ? <div className="py-14"><EmptyList view={view} search={search} onClearSearch={() => setQuery('')}>{importButton}{createButton()}</EmptyList></div>
              : (
                <div className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60', layout === 'list' && 'overflow-hidden rounded-panel border border-rule bg-page shadow-raised')}>
                  <DocumentList items={items} layout={layout} sort={sort} order={order} onSort={(next) => change(next)} onAction={act} />
                  <Pagination
                    page={list.data.page} pageSize={pageSize} total={list.data.total} sizes={PAGE_SIZES}
                    onPage={(next) => { change({ page: next }); window.scrollTo({ top: 0 }); }} onPageSize={(size) => change({ pageSize: size })}
                    className={layout === 'list' ? 'border-t border-rule bg-rail px-4 py-2.5' : 'mt-6'}
                  />
                </div>
              )}
          </div>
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
