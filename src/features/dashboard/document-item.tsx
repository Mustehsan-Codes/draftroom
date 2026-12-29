'use client';

import { ArrowDown, ArrowUp, Copy, EllipsisVertical, FileText, FolderOpen, Lock, LogOut, Pencil, RotateCcw, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Menu, MenuItem, MenuLine } from '@/components/ui/menu';
import { OneLine } from '@/components/ui/tooltip';
import { formatDate, formatFull, formatRecent } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { DocumentSummary } from '@/shared/contracts';
import { usualOrder, type DocumentSort, type SortOrder } from '@/shared/lists';
import { can, ROLE_LABELS } from '@/shared/policy';

export type DocumentAction = 'open' | 'rename' | 'share' | 'duplicate' | 'trash' | 'leave' | 'restore' | 'delete';

interface ItemProps {
  document: DocumentSummary;
  onAction: (action: DocumentAction) => void;
}

/** Your own documents say who else can open them; other people's say what you may do. */
function Access({ document: { role, sharedWith } }: { document: DocumentSummary }) {
  if (role !== 'owner') return <Badge tone="green">{ROLE_LABELS[role]}</Badge>;
  return sharedWith === 0 ? <Badge><Lock size={12} aria-hidden /> Private</Badge> : <Badge><Users size={12} aria-hidden /> Shared with {sharedWith}</Badge>;
}

function Owner({ document: { role, owner } }: { document: DocumentSummary }) {
  const name = role === 'owner' ? 'You' : owner.name;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={owner.name} color={owner.color} size={22} />
      <span className="min-w-0"><OneLine text={name} /></span>
    </span>
  );
}

/** "Edited 12 min ago", or only the time where a column heading already says what it is. */
function Changed({ document: { deletedAt, updatedAt }, bare = false }: { document: DocumentSummary; bare?: boolean }) {
  const time = deletedAt ?? updatedAt;
  const recent = formatRecent(time);
  return (
    <time dateTime={time} title={formatFull(time)}>
      {bare && !deletedAt ? recent : `${deletedAt ? 'Deleted' : 'Edited'} ${recent.replace(/^Just/, 'just')}`}
    </time>
  );
}

/**
 * The title is the link; its hit area covers the whole item. Resting on it fetches the document, so that a click
 * opens it at once. If the text changes in between, the live stream adds what is missing.
 */
function TitleLink({ document }: { document: DocumentSummary }) {
  const [near, setNear] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (document.deletedAt) return <span className="font-medium">{document.title}</span>;
  return (
    <Link
      href={`/documents/${document.id}`} prefetch={near ? true : null} onFocus={() => setNear(true)}
      onPointerEnter={() => { timer.current = setTimeout(() => setNear(true), 60); }} onPointerLeave={() => clearTimeout(timer.current)}
      className="rounded-sm font-medium after:absolute after:inset-0 after:rounded-panel">
      {document.title}
    </Link>
  );
}

function ItemMenu({ document, onAction }: ItemProps) {
  const { role, deletedAt, title } = document;
  return (
    <Menu
      trigger={
        <button
          type="button" aria-label={`Actions for ${title}`}
          className="relative z-10 inline-grid size-9 shrink-0 place-items-center rounded-control text-pencil transition-colors hover:bg-ink/7 hover:text-ink data-[state=open]:bg-ink/7"
        >
          <EllipsisVertical size={18} aria-hidden />
        </button>
      }
    >
      {deletedAt ? (
        <>
          <MenuItem icon={RotateCcw} onSelect={() => onAction('restore')}>Restore</MenuItem>
          <MenuLine />
          <MenuItem icon={Trash2} danger onSelect={() => onAction('delete')}>Delete forever</MenuItem>
        </>
      ) : (
        <>
          <MenuItem icon={FolderOpen} onSelect={() => onAction('open')}>Open</MenuItem>
          {can(role, 'rename') && <MenuItem icon={Pencil} onSelect={() => onAction('rename')}>Rename</MenuItem>}
          {can(role, 'manageAccess') && <MenuItem icon={UserPlus} onSelect={() => onAction('share')}>Share</MenuItem>}
          <MenuItem icon={Copy} onSelect={() => onAction('duplicate')}>Make a copy</MenuItem>
          <MenuLine />
          {can(role, 'delete')
            ? <MenuItem icon={Trash2} danger onSelect={() => onAction('trash')}>Move to Trash</MenuItem>
            : <MenuItem icon={LogOut} danger onSelect={() => onAction('leave')}>Remove from my documents</MenuItem>}
        </>
      )}
    </Menu>
  );
}

/** The first lines of the document, on a small sheet of paper. */
export function DocumentCard({ document, onAction }: ItemProps) {
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-panel border border-rule bg-page shadow-raised transition duration-200 hover:border-pencil/35 hover:shadow-page">
      <div className="h-34 overflow-hidden border-b border-rule bg-desk px-6 pt-5" aria-hidden>
        <div className="h-full overflow-hidden rounded-t-control bg-page px-5 pt-4 font-page text-[0.6875rem] leading-[1.65] whitespace-pre-line text-pencil shadow-page">
          {document.preview || <span className="italic">Empty document</span>}
        </div>
      </div>
      <div className="flex items-start gap-1 pt-3.5 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h3><OneLine text={document.title}><TitleLink document={document} /></OneLine></h3>
          <p className="mt-0.5 truncate text-sm text-pencil"><Changed document={document} /></p>
        </div>
        <ItemMenu document={document} onAction={onAction} />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 px-4 pb-4 text-sm text-pencil">
        <Owner document={document} />
        <Access document={document} />
      </div>
    </li>
  );
}

/** The name gets all the room the other columns don't need. They go by the width of the table, not of the window. */
const COLUMNS = '@2xl:grid-cols-[minmax(0,1fr)_6.75rem_5.75rem_7rem_2.25rem] @4xl:grid-cols-[minmax(0,1fr)_10rem_7rem_7rem_8.5rem_2.25rem]';
const WIDE = 'hidden @2xl:block';
const WIDEST = 'hidden @4xl:block';

export interface Sorting {
  sort: DocumentSort;
  order: SortOrder;
  onSort: (next: { sort: DocumentSort; order: SortOrder }) => void;
}

const HEADINGS: { label: string; sort?: DocumentSort; className?: string }[] = [
  { label: 'Name', sort: 'title' }, { label: 'Owner' }, { label: 'Last edited', sort: 'edited' }, { label: 'Created', sort: 'created', className: WIDEST }, { label: 'Access' },
];

/** A click sorts by that column, and a second click turns the order around. */
export function ListHeading({ sort, order, onSort }: Sorting) {
  return (
    <div role="rowgroup" className={cn('border-b border-rule bg-rail px-4 text-xs font-medium text-pencil', WIDE)}>
      <div role="row" className={cn('grid items-center gap-x-3', COLUMNS)}>
        {HEADINGS.map(({ label, sort: own, className }) => {
          const on = own === sort;
          const Arrow = order === 'asc' ? ArrowUp : ArrowDown;
          return (
            <div key={label} role="columnheader" className={className} aria-sort={on ? (order === 'asc' ? 'ascending' : 'descending') : undefined}>
              {own ? (
                <button
                  type="button" onClick={() => onSort({ sort: own, order: on ? (order === 'asc' ? 'desc' : 'asc') : usualOrder(own) })}
                  className={cn('group -ml-2 inline-flex min-h-10 items-center gap-1 rounded-md px-2 transition-colors hover:text-ink', on && 'text-ink')}
                >
                  {label}<Arrow size={13} className={on ? '' : 'opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50'} aria-hidden />
                </button>
              ) : label}
            </div>
          );
        })}
        <div role="columnheader"><span className="sr-only">Actions</span></div>
      </div>
    </div>
  );
}

export function DocumentRow({ document, onAction }: ItemProps) {
  return (
    <div role="row" className={cn('relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 transition-colors hover:bg-rail', COLUMNS)}>
      <div role="cell" className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-green-wash text-green" aria-hidden><FileText size={18} /></span>
        <div className="min-w-0">
          <OneLine text={document.title}><TitleLink document={document} /></OneLine>
          <p className="truncate text-sm text-pencil @2xl:hidden">{document.role === 'owner' ? 'You' : document.owner.name} · <Changed document={document} /></p>
        </div>
      </div>
      <div role="cell" className={cn('text-sm text-pencil', WIDE)}><Owner document={document} /></div>
      <div role="cell" className={cn('text-sm text-pencil', WIDE)}><Changed document={document} bare /></div>
      <div role="cell" className={cn('text-sm text-pencil', WIDEST)}>{formatDate(document.createdAt)}</div>
      <div role="cell" className={WIDE}><Access document={document} /></div>
      <div role="cell"><ItemMenu document={document} onAction={onAction} /></div>
    </div>
  );
}
