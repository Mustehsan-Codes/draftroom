'use client';

import { Check, type LucideIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from './tooltip';

interface MenuProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  tooltip?: string;
  /** Where the cursor goes when the menu closes, if not back to the trigger. */
  onClosed?: () => void;
}

export function Menu({ trigger, children, align = 'end', tooltip, onClosed }: MenuProps) {
  const opener = <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>;
  return (
    <DropdownMenu.Root modal={false}>
      {tooltip ? <Tooltip label={tooltip}>{opener}</Tooltip> : opener}
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align} sideOffset={6} collisionPadding={8}
          onCloseAutoFocus={onClosed && ((event) => { event.preventDefault(); onClosed(); })}
          className="z-50 min-w-56 animate-appear rounded-panel border border-rule bg-page p-1.5 shadow-float"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const ITEM = 'flex min-h-10 items-center gap-3 rounded-control px-3 text-sm outline-none data-[highlighted]:bg-desk';

interface MenuItemProps {
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  shortcut?: string;
  children: ReactNode;
}

export function MenuItem({ icon: Icon, onSelect, danger = false, shortcut, children }: MenuItemProps) {
  return (
    <DropdownMenu.Item onSelect={onSelect} className={cn(ITEM, danger && 'text-red data-[highlighted]:bg-red-wash')}>
      <Icon size={17} className={cn('shrink-0', !danger && 'text-pencil')} aria-hidden /> <span className="min-w-0 flex-1 truncate">{children}</span>
      {shortcut && <kbd className="font-sans text-xs text-pencil">{shortcut}</kbd>}
    </DropdownMenu.Item>
  );
}

interface MenuChoicesProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string; icon?: LucideIcon; className?: string }[];
}

/** Items of which one is ticked. */
export function MenuChoices<T extends string>({ value, onChange, options }: MenuChoicesProps<T>) {
  return (
    <DropdownMenu.RadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
      {options.map(({ value: own, label, icon: Icon, className }) => (
        <DropdownMenu.RadioItem key={own} value={own} className={ITEM}>
          {Icon && <Icon size={17} className="shrink-0 text-pencil" aria-hidden />}
          <span className={cn('flex-1', className)}>{label}</span>
          <DropdownMenu.ItemIndicator><Check size={16} className="text-green" aria-hidden /></DropdownMenu.ItemIndicator>
        </DropdownMenu.RadioItem>
      ))}
    </DropdownMenu.RadioGroup>
  );
}

export const MenuNote = ({ children }: { children: ReactNode }) => (
  <DropdownMenu.Label className="px-3 py-1.5 text-xs font-medium text-pencil">{children}</DropdownMenu.Label>
);

export const MenuLine = () => <DropdownMenu.Separator className="mx-3 my-1.5 h-px bg-rule" />;
