import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const SHAPE = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-control px-4 text-sm font-medium whitespace-nowrap transition';

const VARIANTS = {
  primary: 'bg-green text-white shadow-raised hover:bg-green-deep',
  secondary: 'border border-rule bg-page shadow-raised hover:bg-rail',
  quiet: 'hover:bg-ink/7',
  danger: 'bg-red text-white shadow-raised hover:bg-red/90',
};

/** For links that are a page's main action. */
export const linkButton = cn(SHAPE, VARIANTS.primary);

type ButtonProps = ComponentProps<'button'> & { variant?: keyof typeof VARIANTS; busy?: boolean };

export function Button({ variant = 'secondary', busy = false, disabled, className, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(SHAPE, 'enabled:active:scale-[0.98] disabled:opacity-60', VARIANTS[variant], className)}
      {...props}
    >
      {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
