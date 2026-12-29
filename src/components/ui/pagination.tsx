'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Select } from './select';

/** The first and last page, the current one and its neighbours. `null` stands for the pages left out. */
export function pagesToShow(page: number, last: number): (number | null)[] {
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  const shown = [1, page - 1, page, page + 1, last].filter((number, index, all) => number >= 1 && number <= last && all.indexOf(number) === index);
  return shown.flatMap((number, index) => {
    const before = shown[index - 1] ?? 0;
    // One missing page is shown instead of a gap: it takes the same room.
    return number - before === 2 ? [number - 1, number] : number - before > 2 ? [null, number] : [number];
  });
}

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  sizes: readonly number[];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  className?: string;
}

export function Pagination({ page, pageSize, total, sizes, onPage, onPageSize, className }: PaginationProps) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="Pages" className={cn('flex flex-wrap items-center gap-x-5 gap-y-3 text-sm text-pencil', className)}>
      <p role="status">
        <span className="font-medium text-ink tabular-nums">{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)}</span> of <span className="tabular-nums">{total}</span>
      </p>
      <div className="flex items-center gap-2 max-sm:hidden">
        <span aria-hidden>Per page</span>
        <Select
          label="Documents per page" value={String(pageSize)} onChange={(size) => onPageSize(Number(size))} narrow
          options={sizes.map((size) => ({ value: String(size), label: String(size) }))}
        />
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="quiet" className="min-h-9 px-2.5" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} aria-hidden /> Previous</Button>
        <ol className="flex items-center gap-1 max-sm:hidden">
          {pagesToShow(page, last).map((number, index) => (
            <li key={number ?? `gap-${index}`}>
              {number === null ? <span className="inline-grid size-9 place-items-center" aria-hidden>…</span> : (
                <button
                  type="button" aria-label={`Page ${number}`} aria-current={number === page ? 'page' : undefined} onClick={() => onPage(number)}
                  className={cn(
                    'inline-grid h-9 min-w-9 place-items-center rounded-control px-2 font-medium tabular-nums transition-colors',
                    number === page ? 'bg-green text-white' : 'text-ink hover:bg-ink/7',
                  )}
                >
                  {number}
                </button>
              )}
            </li>
          ))}
        </ol>
        <span className="px-1 tabular-nums sm:hidden">{page} / {last}</span>
        <Button variant="quiet" className="min-h-9 px-2.5" disabled={page >= last} onClick={() => onPage(page + 1)}>Next <ChevronRight size={16} aria-hidden /></Button>
      </div>
    </nav>
  );
}
