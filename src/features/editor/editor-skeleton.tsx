import { Skeleton } from '@/components/ui/skeleton';

/** The outline of the editor, shown from the click until the text is there. */
export function EditorSkeleton() {
  return (
    <div role="status" aria-label="Opening the document" className="flex h-dvh flex-col">
      <div className="flex min-h-15 items-center gap-3 px-4">
        <Skeleton className="size-9" /><Skeleton className="h-5 w-52" /><Skeleton className="ml-auto h-10 w-24" /><Skeleton className="hidden size-9 rounded-full sm:block" />
      </div>
      <Skeleton className="mx-2 h-12.5 rounded-panel sm:mx-auto sm:w-152" />
      <div className="mx-auto mt-4 w-full max-w-[794px] flex-1 space-y-4 overflow-hidden bg-page px-5 py-9 sm:rounded-t-panel sm:px-24 sm:py-24 sm:shadow-sheet">
        <Skeleton className="mb-8 h-8 w-1/2" />
        <Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-9 mb-6 h-6 w-1/3" />
        <Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  );
}
