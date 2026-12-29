import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DocumentPage, DocumentSort, DocumentView } from '@/shared/contracts';

export function useDocuments(view: DocumentView, search: string, sort: DocumentSort) {
  return useInfiniteQuery({
    queryKey: ['documents', view, search, sort],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ view, sort, ...(search && { search }), ...(pageParam && { cursor: pageParam }) });
      return api<DocumentPage>(`/api/documents?${query}`);
    },
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
}

/** Refetches every document list after something changed. */
export function useRefreshDocuments() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['documents'] });
}

export const createDocument = () => api<{ id: string }>('/api/documents', { json: {} });
export const duplicateDocument = (id: string) => api<{ id: string }>(`/api/documents/${id}/duplicate`, { method: 'POST' });
export const renameDocument = (id: string, title: string) => api(`/api/documents/${id}`, { method: 'PATCH', json: { title } });
export const trashDocument = (id: string) => api(`/api/documents/${id}`, { method: 'DELETE' });
export const restoreDocument = (id: string) => api(`/api/documents/${id}/restore`, { method: 'POST' });
export const deleteForever = (id: string) => api(`/api/documents/${id}?permanent=1`, { method: 'DELETE' });
export const leaveDocument = (id: string, userId: string) => api(`/api/documents/${id}/shares/${userId}`, { method: 'DELETE' });
