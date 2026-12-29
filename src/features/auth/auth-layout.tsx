import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { PRODUCT } from '@/shared/product';

/** The frame around signing in and registering, with the way to the other one always in the same corner. */
export function AuthLayout({ question, other, children }: { question: string; other: { label: string; href: string }; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8 sm:py-5">
        <Brand />
        <p className="flex items-center gap-3 text-sm text-pencil">
          <span className="hidden sm:inline">{question}</span>
          <Link href={other.href} className="inline-flex min-h-10 items-center rounded-control border border-rule bg-page px-4 font-medium text-ink shadow-raised transition-colors hover:bg-rail">
            {other.label}
          </Link>
        </p>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pt-4 pb-10 sm:px-8">{children}</main>
      <footer className="px-5 pb-6 text-center text-sm text-pencil sm:px-8">{PRODUCT.tagline}</footer>
    </div>
  );
}
