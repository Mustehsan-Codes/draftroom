import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CommentThread, Suggestion } from '@/shared/contracts';

/** Everything filed under ['document', id] is refetched when the live stream reports a change. */
export function useReview(documentId: string, enabled: boolean) {
  const comments = useQuery({
    queryKey: ['document', documentId, 'comments'],
    queryFn: () => api<CommentThread[]>(`/api/documents/${documentId}/comments`),
    enabled,
  });
  const suggestions = useQuery({
    queryKey: ['document', documentId, 'suggestions'],
    queryFn: () => api<Suggestion[]>(`/api/documents/${documentId}/suggestions`),
    enabled,
  });
  return { comments, suggestions };
}
