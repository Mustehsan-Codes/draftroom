'use client';

import { FileText, Files, LogOut, Trash2, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { Avatar } from '@/components/ui/avatar';
import { Menu, MenuItem, MenuNote } from '@/components/ui/menu';
import { signOut } from '@/features/auth/client';
import { cn } from '@/lib/cn';
import type { PersonWithEmail } from '@/shared/contracts';
import type { DocumentView } from '@/shared/lists';

interface ViewInfo {
  title: string;
  /** For the tab bar on phones, where there is room for one word. */
  short: string;
  text: string;
  icon: LucideIcon;
}

export const VIEWS: Record<DocumentView, ViewInfo> = {
  all: { title: 'All documents', short: 'All', text: 'Everything you own and everything shared with you.', icon: Files },
  mine: { title: 'My documents', short: 'Mine', text: 'Documents you own. Only people you add can open them.', icon: FileText },
  shared: { title: 'Shared with me', short: 'Shared', text: 'Documents other people have given you access to.', icon: Users },
  trash: { title: 'Trash', short: 'Trash', text: 'Hidden from everyone but you. Restoring a document brings its sharing back.', icon: Trash2 },
};

export function AccountMenu({ user, compact = false }: { user: PersonWithEmail; compact?: boolean }) {
  return (
    <Menu
      align={compact ? 'end' : 'start'}
      trigger={
        <button
          type="button" aria-label={`Account: ${user.name}`}
          className={cn('flex shrink-0 items-center gap-3 text-left transition-colors hover:bg-ink/7', compact ? 'rounded-full p-1' : 'min-h-13 w-full rounded-control px-2')}
        >
          <Avatar name={user.name} color={user.color} size={32} />
          {!compact && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{user.name}</span>
              <span className="block truncate text-xs text-pencil">{user.email}</span>
            </span>
          )}
        </button>
      }
    >
      <MenuNote>Signed in as {user.email}</MenuNote>
      <MenuItem icon={LogOut} onSelect={() => void signOut()}>Sign out</MenuItem>
    </Menu>
  );
}

/** A column on wide screens. On phones, a bar with the account on top and the views as tabs within thumb reach. */
export function Sidebar({ user, view }: { user: PersonWithEmail; view: DocumentView }) {
  return (
    <header className="md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:border-r md:border-rule md:bg-rail">
      <div className="flex items-center justify-between px-4 pt-3 md:px-6 md:pt-6">
        <Link href="/documents" className="rounded-control"><Brand /></Link>
        <div className="md:hidden"><AccountMenu user={user} compact /></div>
      </div>
      <nav
        aria-label="Documents"
        className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:grid max-md:grid-cols-4 max-md:border-t max-md:border-rule max-md:bg-page max-md:px-2 max-md:pt-1.5 max-md:pb-[max(0.4rem,env(safe-area-inset-bottom))] md:mt-8 md:flex md:flex-col md:gap-1 md:px-3"
      >
        {(Object.keys(VIEWS) as DocumentView[]).map((name) => {
          const { title, short, icon: Icon } = VIEWS[name];
          const current = name === view;
          return (
            <Link
              key={name}
              href={name === 'all' ? '/documents' : `/documents?view=${name}`}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'flex items-center rounded-control transition-colors max-md:min-h-13 max-md:flex-col max-md:justify-center max-md:gap-0.5 max-md:text-xs md:min-h-10 md:gap-3 md:px-3 md:text-sm',
                current ? 'font-semibold text-green-deep md:bg-green-wash' : 'text-pencil hover:text-ink md:text-ink md:hover:bg-ink/6',
              )}
            >
              <Icon size={19} strokeWidth={current ? 2.25 : 2} aria-hidden />
              <span className="md:hidden">{short}</span>
              <span className="max-md:hidden">{title}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden border-t border-rule p-3 md:block"><AccountMenu user={user} /></div>
    </header>
  );
}
