import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const VARIANTS = {
  primary: 'bg-green text-white hover:bg-green-deep',
  secondary: 'border border-rule bg-page hover:bg-rail',
  quiet: 'hover:bg-ink/7',
  danger: 'bg-red text-white hover:bg-red/90',
};

type ButtonProps = ComponentProps<'button'> & { variant?: keyof typeof VARIANTS; busy?: boolean };

export function Button({ variant = 'secondary', busy = false, disabled, className, children, type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        'inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-3 text-sm font-medium transition-colors disabled:opacity-55',
        VARIANTS[variant], className,
      )}
      {...props}
    >
      {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
