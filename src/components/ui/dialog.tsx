'use client';

import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button } from './button';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
}

export function Dialog({ open, onOpenChange, title, description, wide = false, children }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/35 backdrop-blur-[2px]" />
        <RadixDialog.Content
          {...(!description && { 'aria-describedby': undefined })}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[88dvh] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 animate-appear flex-col overflow-hidden rounded-dialog bg-page shadow-float',
            wide ? 'max-w-xl' : 'max-w-md',
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 px-6 pt-6">
            <RadixDialog.Title className="text-xl font-semibold tracking-tight wrap-anywhere">{title}</RadixDialog.Title>
            <RadixDialog.Close aria-label="Close" className="-mt-1.5 -mr-2 inline-grid size-9 shrink-0 place-items-center rounded-control hover:bg-ink/7">
              <X size={18} aria-hidden />
            </RadixDialog.Close>
          </div>
          {description && <RadixDialog.Description className="mt-1 shrink-0 px-6 text-sm text-pencil">{description}</RadixDialog.Description>}
          {/* Scrolls inside the round corners. The title stays in sight. */}
          <div className="min-h-0 overflow-y-auto px-6 pt-1 pb-6">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<unknown>;
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, danger = false, onConfirm }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      {error && <p role="alert" className="mt-3 text-sm text-red">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={() => void confirm()}>{confirmLabel}</Button>
      </div>
    </Dialog>
  );
}
