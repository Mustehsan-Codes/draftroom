'use client';

import { FileText, Files, LogOut, Trash2, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { Avatar } from '@/components/ui/avatar';
import { Menu, MenuItem, MenuNote } from '@/components/ui/menu';
import { signOut } from '@/features/auth/client';
import { cn } from '@/lib/cn';
import type { DocumentView, PersonWithEmail } from '@/shared/contracts';

export const VIEW_TITLES: Record<DocumentView, string> = {
  all: 'All documents',
  mine: 'My documents',
  shared: 'Shared with me',
  trash: 'Trash',
};
const ICONS: Record<DocumentView, LucideIcon> = { all: Files, mine: FileText, shared: Users, trash: Trash2 };

export function AccountMenu({ user }: { user: PersonWithEmail }) {
  return (
    <Menu
      trigger={
        <button type="button" aria-label={`Account: ${user.name}`} className="flex min-h-11 items-center gap-2.5 rounded-control px-1.5 text-left hover:bg-ink/7">
          <Avatar name={user.name} color={user.color} size={30} />
          <span className="hidden min-w-0 md:block">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-xs text-pencil">{user.email}</span>
          </span>
        </button>
      }
    >
      <MenuNote>Signed in as {user.email}</MenuNote>
      <MenuItem icon={LogOut} onSelect={() => void signOut()}>Sign out</MenuItem>
    </Menu>
  );
}

/** A column on wide screens; a top bar with tabs on narrow ones. */
export function Sidebar({ user, view }: { user: PersonWithEmail; view: DocumentView }) {
  return (
    <header className="border-b border-rule bg-rail md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0">
      <div className="flex items-center justify-between px-4 pt-3 md:px-5 md:pt-6">
        <Link href="/documents" className="rounded-control"><Brand /></Link>
        <div className="md:hidden"><AccountMenu user={user} /></div>
      </div>
      <nav aria-label="Documents" className="mt-2 flex gap-1 overflow-x-auto px-3 pb-2 md:mt-7 md:flex-col md:pb-0">
        {(Object.keys(VIEW_TITLES) as DocumentView[]).map((name) => {
          const Icon = ICONS[name];
          const current = name === view;
          return (
            <Link
              key={name}
              href={name === 'all' ? '/documents' : `/documents?view=${name}`}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'flex min-h-10 shrink-0 items-center gap-2.5 rounded-control px-3 text-sm whitespace-nowrap',
                current ? 'bg-green-wash font-semibold text-green-deep' : 'hover:bg-ink/6',
              )}
            >
              <Icon size={17} aria-hidden /> {VIEW_TITLES[name]}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden p-3 md:block"><AccountMenu user={user} /></div>
    </header>
  );
}
