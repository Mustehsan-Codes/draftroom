'use client';

import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from './tooltip';

type IconButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  icon: LucideIcon;
  label: string;
  /** Shown after the label in the tooltip, for example "Ctrl+B". */
  shortcut?: string;
  /** Set for toggles, so assistive technology announces the state. */
  pressed?: boolean;
};

export function IconButton({ icon: Icon, label, shortcut, pressed, className, ...props }: IconButtonProps) {
  return (
    <Tooltip label={shortcut ? `${label} (${shortcut})` : label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          'inline-grid size-9 shrink-0 place-items-center rounded-control transition-colors disabled:opacity-40',
          pressed ? 'bg-green-wash text-green-deep' : 'text-ink enabled:hover:bg-ink/7', className,
        )}
        {...props}
      >
        <Icon size={18} aria-hidden />
      </button>
    </Tooltip>
  );
}
