import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

/** Moves on after signing in. Without a full page load, so the next page responds to the first click. */
export function useEnter(returnTo: string): () => void {
  const router = useRouter();
  const cache = useQueryClient();
  return () => {
    cache.clear(); // Anything loaded for whoever used this tab before.
    router.replace(returnTo);
  };
}
