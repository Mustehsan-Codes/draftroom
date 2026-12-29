'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import { cn } from '@/lib/cn';

interface SelectProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; text?: string }[];
  disabled?: boolean;
  /** For short items, such as numbers. */
  narrow?: boolean;
  className?: string;
}

/** Chooses one item from a list that looks like our menus. Arrow keys, typing a first letter and Escape all work. */
export function Select<T extends string>({ label, value, onChange, options, disabled, narrow = false, className }: SelectProps<T>) {
  return (
    <RadixSelect.Root value={value} onValueChange={(next) => onChange(next as T)} disabled={disabled}>
      <RadixSelect.Trigger
        aria-label={label}
        className={cn(
          'inline-flex min-h-9 shrink-0 items-center justify-between gap-2 rounded-control border border-rule bg-page pr-2.5 pl-3 text-sm transition-colors hover:border-pencil/60 disabled:opacity-55 data-[state=open]:border-green',
          className,
        )}
      >
        <RadixSelect.Value />
        <RadixSelect.Icon asChild><ChevronDown size={15} className="text-pencil" aria-hidden /></RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper" align="end" sideOffset={6} collisionPadding={8}
          className={cn(
            'z-50 max-h-(--radix-select-content-available-height) max-w-[calc(100vw-1rem)] animate-appear overflow-y-auto rounded-panel border border-rule bg-page p-1.5 shadow-float',
            narrow ? 'min-w-(--radix-select-trigger-width)' : 'w-72',
          )}
        >
          <RadixSelect.Viewport>
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value} value={option.value}
                className="flex min-h-10 cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-sm outline-none data-[highlighted]:bg-desk"
              >
                <span className="min-w-0 flex-1">
                  <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                  {option.text && <span className="block text-[0.8125rem] text-pencil">{option.text}</span>}
                </span>
                <RadixSelect.ItemIndicator><Check size={16} className="text-green" aria-hidden /></RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
