'use client';

import { ArrowLeft, Eye, History, MessageSquareText, Pencil, UserPlus, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Tooltip } from '@/components/ui/tooltip';
import { AccountMenu } from '@/features/dashboard/sidebar';
import { ExportMenu } from '@/features/files/export-menu';
import type { DocumentDetail, PersonWithEmail } from '@/shared/contracts';
import { can, type Role, type ShareRole } from '@/shared/policy';
import type { SessionState } from './document-session';
import { PeopleHere } from './people-here';
import { SaveStatus } from './save-status';
import type { Panel } from './side-panel';
import { TitleField } from './title-field';

const YOUR_ACCESS: Record<ShareRole, { icon: LucideIcon; text: string }> = {
  editor: { icon: Pencil, text: 'Can edit' },
  commenter: { icon: MessageSquareText, text: 'Can comment' },
  viewer: { icon: Eye, text: 'View only' },
};

/** What someone else's document lets you do. Owners don't need telling. */
function YourAccess({ role, owner }: { role: Role; owner: string }) {
  if (role === 'owner') return null;
  const { icon: Icon, text } = YOUR_ACCESS[role];
  return (
    <Tooltip label={`${owner} owns this document`}>
      <span className="hidden rounded-full lg:inline-flex" tabIndex={0}><Badge tone="green"><Icon size={12} aria-hidden /> {text}</Badge></span>
    </Tooltip>
  );
}

interface EditorHeaderProps {
  user: PersonWithEmail;
  document: DocumentDetail;
  role: Role;
  session: SessionState;
  /** False for people who can't change the text, and so have nothing to save. */
  showSaving: boolean;
  openCount: number;
  panel: Panel | null;
  onPanel: (panel: Panel | null) => void;
  onShare: () => void;
  onRetry: () => void;
  onRenamed: () => void;
  settle: () => Promise<void>;
}

export function EditorHeader({ user, document, role, session, showSaving, openCount, panel, onPanel, onShare, onRetry, onRenamed, settle }: EditorHeaderProps) {
  const toggle = (name: Panel) => onPanel(panel === name ? null : name);
  const mayViewHistory = can(role, 'viewHistory');
  const mayShare = can(role, 'manageAccess');
  return (
    <header className="flex min-h-15 shrink-0 items-center gap-1 px-2 sm:gap-1.5 sm:px-4">
      <Tooltip label="Back to documents">
        <Link href="/documents" aria-label="Back to documents" className="inline-grid size-10 shrink-0 place-items-center rounded-control transition-colors hover:bg-ink/7">
          <ArrowLeft size={19} aria-hidden />
        </Link>
      </Tooltip>
      <div className="flex min-w-0 flex-1 flex-col items-start lg:flex-row lg:items-center lg:gap-3">
        <TitleField documentId={document.id} title={document.title} canRename={can(role, 'rename')} onRenamed={onRenamed} />
        <YourAccess role={role} owner={document.owner.name} />
        {showSaving && <div className="flex max-w-full min-w-0 px-2 lg:px-0"><SaveStatus session={session} onRetry={onRetry} /></div>}
      </div>
      <PeopleHere tabs={session.people} userId={user.id} />
      <div className="hidden items-center gap-0.5 sm:flex">
        <ExportMenu documentId={document.id} attachments={document.attachments} beforeExport={settle} />
        {mayViewHistory && <IconButton icon={History} label="Version history" className="size-10" pressed={panel === 'history'} onClick={() => toggle('history')} />}
      </div>
      {can(role, 'comment') && (
        <span className="relative">
          <IconButton icon={MessageSquareText} label={openCount > 0 ? `Review, ${openCount} open` : 'Review'} className="size-10" pressed={panel === 'review'} onClick={() => toggle('review')} />
          {openCount > 0 && (
            <span aria-hidden className="pointer-events-none absolute top-0.5 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-marker px-1 text-[0.6875rem] leading-none font-bold text-ink ring-2 ring-desk">{openCount}</span>
          )}
        </span>
      )}
      <Button variant={mayShare ? 'primary' : 'secondary'} className="ml-1 max-sm:w-10 max-sm:px-0" onClick={onShare}>
        {mayShare ? <UserPlus size={17} aria-hidden /> : <Users size={17} aria-hidden />}<span className="max-sm:sr-only">{mayShare ? 'Share' : 'People'}</span>
      </Button>
      <div className="sm:hidden">
        <ExportMenu documentId={document.id} attachments={document.attachments} beforeExport={settle} compact={{ onHistory: mayViewHistory ? () => toggle('history') : undefined }} />
      </div>
      <div className="ml-1 hidden sm:block"><AccountMenu user={user} compact /></div>
    </header>
  );
}
