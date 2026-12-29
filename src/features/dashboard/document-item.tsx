'use client';

import { Copy, EllipsisVertical, FileText, FolderOpen, Lock, LogOut, Pencil, RotateCcw, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Menu, MenuItem, MenuLine } from '@/components/ui/menu';
import { formatDate, formatFull, formatRecent } from '@/lib/format';
import type { DocumentSummary } from '@/shared/contracts';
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
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={owner.name} color={owner.color} size={22} />
      <span className="truncate">{role === 'owner' ? 'You' : owner.name}</span>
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

/** The title is the link; its hit area covers the whole item. */
function TitleLink({ document }: { document: DocumentSummary }) {
  if (document.deletedAt) return <span className="font-medium">{document.title}</span>;
  return <Link href={`/documents/${document.id}`} className="rounded-sm font-medium after:absolute after:inset-0 after:rounded-panel">{document.title}</Link>;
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
          <h3 className="truncate"><TitleLink document={document} /></h3>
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

const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_10rem_9rem_8rem_9rem_2.25rem]';

export function ListHeading() {
  return (
    <div className={`hidden gap-x-4 border-b border-rule bg-rail px-4 py-2.5 text-xs font-medium text-pencil lg:grid ${COLUMNS}`} aria-hidden>
      <span>Name</span><span>Owner</span><span>Last edited</span><span>Created</span><span>Access</span>
    </div>
  );
}

export function DocumentRow({ document, onAction }: ItemProps) {
  return (
    <li className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2.5 transition-colors hover:bg-rail ${COLUMNS}`}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-green-wash text-green" aria-hidden><FileText size={18} /></span>
        <div className="min-w-0">
          <h3 className="truncate"><TitleLink document={document} /></h3>
          <p className="truncate text-sm text-pencil lg:hidden">{document.role === 'owner' ? 'You' : document.owner.name} · <Changed document={document} /></p>
        </div>
      </div>
      <span className="hidden text-sm text-pencil lg:block"><Owner document={document} /></span>
      <span className="hidden text-sm text-pencil lg:block"><Changed document={document} bare /></span>
      <span className="hidden text-sm text-pencil lg:block">{formatDate(document.createdAt)}</span>
      <span className="hidden lg:block"><Access document={document} /></span>
      <ItemMenu document={document} onAction={onAction} />
    </li>
  );
}
