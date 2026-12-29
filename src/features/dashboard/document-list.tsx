'use client';

import { FilePlus2, SearchX, Trash2, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Notice } from '@/components/notice';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { DocumentSummary } from '@/shared/contracts';
import type { DocumentView } from '@/shared/lists';
import { DocumentCard, DocumentRow, ListHeading, type DocumentAction, type Sorting } from './document-item';
import { VIEWS } from './sidebar';

export type Layout = 'grid' | 'list';

const GRID = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3';
const LIST = 'overflow-hidden rounded-panel border border-rule bg-page shadow-raised';

interface DocumentListProps extends Sorting {
  items: DocumentSummary[];
  layout: Layout;
  onAction: (document: DocumentSummary, action: DocumentAction) => void;
}

export function DocumentList({ items, layout, onAction, ...sorting }: DocumentListProps) {
  if (layout === 'grid') {
    return (
      <>
        <h2 className="sr-only">Documents</h2>
        <ul className={GRID}>
          {items.map((document) => <DocumentCard key={document.id} document={document} onAction={(action) => onAction(document, action)} />)}
        </ul>
      </>
    );
  }
  return (
    <div role="table" aria-label="Documents" className="@container">
      <ListHeading {...sorting} />
      <div role="rowgroup" className="divide-y divide-rule">
        {items.map((document) => <DocumentRow key={document.id} document={document} onAction={(action) => onAction(document, action)} />)}
      </div>
    </div>
  );
}

export function LoadingList({ layout }: { layout: Layout }) {
  const items = Array.from({ length: 6 }, (_, index) => index);
  return (
    <div role="status" aria-label="Loading documents" className={layout === 'grid' ? GRID : `${LIST} divide-y divide-rule`}>
      {items.map((item) => (layout === 'grid' ? (
        <div key={item} className="overflow-hidden rounded-panel border border-rule bg-page">
          <Skeleton className="h-34 rounded-none" />
          <div className="space-y-2.5 p-4"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3.5 w-1/3" /><Skeleton className="mt-4 h-5 w-full" /></div>
        </div>
      ) : (
        <div key={item} className="flex items-center gap-3 px-4 py-3"><Skeleton className="size-9" /><Skeleton className="h-4 w-1/3" /><Skeleton className="ml-auto h-4 w-1/4" /></div>
      )))}
    </div>
  );
}

/** `children` are the ways to start a document. */
export function EmptyList({ view, search, onClearSearch, children }: { view: DocumentView; search: string; onClearSearch: () => void; children: ReactNode }) {
  if (search) {
    return (
      <Notice icon={SearchX} title="No matches" text={`Nothing in ${VIEWS[view].title} contains “${search}”.`}>
        <Button onClick={onClearSearch}>Clear search</Button>
      </Notice>
    );
  }
  switch (view) {
    case 'trash': return <Notice icon={Trash2} title="Trash is empty" text="Documents you delete wait here until you delete them forever." />;
    case 'shared': return <Notice icon={Users} title="Nothing shared with you yet" text="When someone gives you access to a document, it appears here." />;
    case 'all': case 'mine': return (
      <Notice icon={FilePlus2} title="Write your first document" text="Start with a blank page, or import a Word, Markdown or text file. You can share it whenever you’re ready.">
        {children}
      </Notice>
    );
  }
}
