'use client';

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Tooltip } from './tooltip';

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  /** With an icon, the label is shown as a tooltip instead. */
  options: readonly { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
}

/** A few choices, of which exactly one is on. */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 rounded-control bg-ink/6 p-1">
      {options.map(({ value: own, label: name, icon: Icon }) => {
        const on = own === value;
        const button = (
          <button
            key={own} type="button" aria-pressed={on} aria-label={Icon ? name : undefined} onClick={() => onChange(own)}
            className={cn(
              'inline-flex min-h-8 items-center justify-center rounded-md text-sm font-medium transition-colors', Icon ? 'w-9' : 'px-3',
              on ? 'bg-page text-ink shadow-raised' : 'text-pencil hover:text-ink',
            )}
          >
            {Icon ? <Icon size={17} aria-hidden /> : name}
          </button>
        );
        return Icon ? <Tooltip key={own} label={name}>{button}</Tooltip> : button;
      })}
    </div>
  );
}
