import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Badge({ tone = 'plain', children }: { tone?: 'plain' | 'green'; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        tone === 'green' ? 'bg-green-wash text-green-deep' : 'bg-desk text-pencil',
      )}
    >
      {children}
    </span>
  );
}
