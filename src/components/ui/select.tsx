import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/** The browser's own list, which works best on phones and with assistive technology, with our look when closed. */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative inline-flex shrink-0">
      <select
        className={cn(
          'min-h-9 appearance-none rounded-control border border-rule bg-page pr-8 pl-3 text-sm transition-colors hover:border-pencil/60 disabled:opacity-55', className,
        )}
        {...props}
      />
      <ChevronDown size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-pencil" aria-hidden />
    </span>
  );
}
