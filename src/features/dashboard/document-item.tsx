'use client';

import { Copy, EllipsisVertical, FolderOpen, LogOut, Pencil, RotateCcw, Trash2, UserPlus, Users } from 'lucide-react';
import Link from 'next/link';
import { Menu, MenuItem, MenuLine } from '@/components/ui/menu';
import { formatDate, formatFull, formatRecent } from '@/lib/format';
import type { DocumentSummary } from '@/shared/contracts';
import { can, ROLE_LABELS } from '@/shared/policy';

export type DocumentAction = 'open' | 'rename' | 'share' | 'duplicate' | 'trash' | 'leave' | 'restore' | 'delete';

interface ItemProps {
  document: DocumentSummary;
  onAction: (action: DocumentAction) => void;
}

const ownerName = ({ role, owner }: DocumentSummary) => (role === 'owner' ? 'You' : owner.name);

/** Says how a document is shared, from this person's side. */
function Sharing({ document }: { document: DocumentSummary }) {
  if (document.role !== 'owner') return <>{ROLE_LABELS[document.role]}</>;
  if (document.sharedWith === 0) return <>Private</>;
  return <><Users size={14} aria-hidden /> Shared with {document.sharedWith}</>;
}

/** The title is the link; its hit area covers the whole item. */
function TitleLink({ document }: { document: DocumentSummary }) {
  const style = 'font-medium after:absolute after:inset-0';
  if (document.deletedAt) return <span className="font-medium">{document.title}</span>;
  return <Link href={`/documents/${document.id}`} className={style}>{document.title}</Link>;
}

function ItemMenu({ document, onAction }: ItemProps) {
  const { role, deletedAt, title } = document;
  return (
    <Menu
      trigger={
        <button type="button" aria-label={`Actions for ${title}`} className="relative z-10 inline-grid size-9 shrink-0 place-items-center rounded-control hover:bg-ink/7">
          <EllipsisVertical size={18} aria-hidden />
        </button>
      }
    >
      {deletedAt ? (
        <>
          <MenuItem icon={RotateCcw} onSelect={() => onAction('restore')}>Restore</MenuItem>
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

export function DocumentCard({ document, onAction }: ItemProps) {
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-panel border border-rule bg-page transition-shadow hover:shadow-page">
      <div className="h-36 overflow-hidden border-b border-rule px-5 pt-4 font-page text-[0.8125rem] leading-relaxed whitespace-pre-line text-pencil" aria-hidden>
        {document.preview || <span className="italic">Empty document</span>}
      </div>
      <div className="flex items-start gap-1 py-3 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate"><TitleLink document={document} /></h2>
          <p className="mt-0.5 truncate text-sm text-pencil">{ownerName(document)} · <Changed document={document} /></p>
          <p className="mt-1 flex items-center gap-x-1.5 text-sm text-pencil">
            <Sharing document={document} /> <span aria-hidden>·</span> Created {formatDate(document.createdAt)}
          </p>
        </div>
        <ItemMenu document={document} onAction={onAction} />
      </div>
    </li>
  );
}

function Changed({ document: { deletedAt, updatedAt } }: { document: DocumentSummary }) {
  const time = deletedAt ?? updatedAt;
  return <time dateTime={time} title={formatFull(time)}>{deletedAt ? 'Deleted' : 'Edited'} {formatRecent(time).toLowerCase()}</time>;
}

export function DocumentRow({ document, onAction }: ItemProps) {
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2 hover:bg-rail lg:grid-cols-[minmax(0,1fr)_9rem_9rem_9rem_8rem_auto]">
      <div className="min-w-0">
        <h2 className="truncate"><TitleLink document={document} /></h2>
        <p className="truncate text-sm text-pencil lg:hidden">{ownerName(document)} · <Changed document={document} /></p>
      </div>
      <span className="hidden truncate text-sm text-pencil lg:block">{ownerName(document)}</span>
      <span className="hidden text-sm text-pencil lg:block"><Changed document={document} /></span>
      <span className="hidden text-sm text-pencil lg:block">Created {formatDate(document.createdAt)}</span>
      <span className="hidden items-center gap-1.5 text-sm text-pencil lg:flex"><Sharing document={document} /></span>
      <ItemMenu document={document} onAction={onAction} />
    </li>
  );
}
