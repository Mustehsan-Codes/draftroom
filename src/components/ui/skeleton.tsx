import { cn } from '@/lib/cn';

/** Stands in for something that is loading, in roughly its shape. */
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-control bg-ink/7', className)} />;
