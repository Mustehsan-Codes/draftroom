'use client';

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { messageOf } from '@/lib/api';

interface ComposerProps {
  label: string;
  submitLabel: string;
  initial?: string;
  maxLength: number;
  allowEmpty?: boolean;
  autoFocus?: boolean;
  onSubmit: (text: string) => Promise<unknown>;
  onCancel?: () => void;
}

/** A small text box with its own busy and error state. Ctrl+Enter sends. */
export function Composer({ label, submitLabel, initial = '', maxLength, allowEmpty = false, autoFocus = false, onSubmit, onCancel }: ComposerProps) {
  const id = useId();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || (!allowEmpty && !text.trim())) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit(text);
      setText('');
    } catch (failure) {
      setError(messageOf(failure));
    }
    setBusy(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void submit();
    if (event.key === 'Escape' && onCancel) onCancel();
  };

  return (
    <form onSubmit={(event) => void submit(event)}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      <textarea
        id={id} value={text} maxLength={maxLength} rows={2} autoFocus={autoFocus} onKeyDown={onKeyDown}
        onChange={(event) => setText(event.target.value)}
        className="field-sizing-content max-h-60 min-h-18 w-full resize-none rounded-lg border border-rule bg-page px-3 py-2 text-sm transition-colors hover:border-pencil/60"
      />
      {error && <p role="alert" className="mt-1 text-sm text-red">{error}</p>}
      <div className="mt-2 flex justify-end gap-1.5">
        {onCancel && <Button variant="quiet" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" variant="primary" busy={busy} disabled={!allowEmpty && !text.trim()}>{submitLabel}</Button>
      </div>
    </form>
  );
}
