import { PRODUCT } from '@/shared/product';

/** A page with a proofreader's insertion mark. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold tracking-tight">
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
        <rect x="2.5" y="1" width="19" height="22" rx="5.5" fill="var(--color-green)" />
        <path d="M7 7.5h10M7 11h6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M11 18.5l3-4.5 3 4.5" stroke="var(--color-marker)" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={compact ? 'sr-only' : 'text-[1.0625rem]'}>{PRODUCT.name}</span>
    </span>
  );
}
