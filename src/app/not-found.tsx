import Link from 'next/link';
import { Brand } from '@/components/brand';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <Brand />
      <h1 className="mt-8 text-2xl font-semibold tracking-tight">This page isn’t available</h1>
      <p className="mt-2 text-pencil">The document may have been deleted, or it isn’t shared with the account you’re using.</p>
      <Link href="/documents" className="mt-6 font-medium text-green underline underline-offset-2">Go to your documents</Link>
    </main>
  );
}
