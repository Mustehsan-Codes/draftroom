import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DocumentPage } from '@/shared/contracts';
import type { DocumentSort, DocumentView, SortOrder } from '@/shared/lists';

export interface ListRequest {
  view: DocumentView;
  search: string;
  sort: DocumentSort;
  order: SortOrder;
  page: number;
  pageSize: number;
}

/** One page of documents. The page before stays in sight until the next one is there. */
export function useDocuments(request: ListRequest, enabled = true) {
  const query = new URLSearchParams(Object.entries(request).map(([key, value]) => [key, String(value)]));
  return useQuery({
    queryKey: ['documents', request],
    queryFn: () => api<DocumentPage>(`/api/documents?${query}`),
    placeholderData: keepPreviousData,
    enabled,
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
