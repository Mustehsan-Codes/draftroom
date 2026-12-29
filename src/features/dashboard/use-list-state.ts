import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { DOCUMENT_SORTS, PAGE_SIZES, usualOrder, type DocumentSort, type SortOrder } from '@/shared/contracts';

interface ListState {
  search: string;
  sort: DocumentSort;
  order: SortOrder;
  page: number;
  pageSize: number;
}

/**
 * The search, the order and the page live in the address, so a reload or the Back button returns to the same place.
 * Anything but a new page starts again at page 1.
 */
export function useListState(): ListState & { change: (next: Partial<ListState>) => void } {
  const params = useSearchParams();
  const sort = DOCUMENT_SORTS.find((name) => name !== 'match' && name === params.get('sort')) ?? 'edited';
  const order = params.get('order');
  const change = useCallback((next: Partial<ListState>) => {
    const query = new URLSearchParams(window.location.search);
    query.delete('page');
    if (next.sort) query.delete('order');
    for (const [key, value] of Object.entries(next)) {
      if (value === '' || value === 1) query.delete(key);
      else query.set(key, String(value));
    }
    window.history.replaceState(null, '', query.size > 0 ? `?${query}` : window.location.pathname);
  }, []);
  return {
    search: params.get('search') ?? '',
    sort,
    order: order === 'asc' || order === 'desc' ? order : usualOrder(sort),
    page: Math.max(1, Math.trunc(Number(params.get('page'))) || 1),
    pageSize: PAGE_SIZES.find((size) => size === Number(params.get('pageSize'))) ?? PAGE_SIZES[0],
    change,
  };
}
