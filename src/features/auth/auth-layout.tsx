import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col px-4 py-6 sm:px-6 sm:py-10">
      <Brand />
      <div className="my-auto py-8">{children}</div>
    </main>
  );
}
