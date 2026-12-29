'use client';

import { CircleAlert, Eye, EyeOff } from 'lucide-react';
import { useId, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const inputStyle = 'min-h-11 w-full rounded-control border border-rule bg-page px-3.5 text-[0.9375rem] transition-colors placeholder:text-pencil hover:border-pencil/60 aria-invalid:border-red';

type FieldProps = ComponentProps<'input'> & { label: string; error?: string; hint?: string };

/** A labelled input with its hint or error. Password fields get a button that shows what was typed. */
export function Field({ label, error, hint, className, type, ...props }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const secret = type === 'password';
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={secret && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(inputStyle, secret && 'pr-12')}
          {...props}
        />
        {secret && (
          <button
            type="button" aria-label={visible ? 'Hide password' : 'Show password'} aria-controls={id} onClick={() => setVisible(!visible)}
            className="absolute top-1/2 right-1 inline-grid size-9 -translate-y-1/2 place-items-center rounded-md text-pencil transition-colors hover:bg-ink/7 hover:text-ink"
          >
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={cn('mt-1.5 flex items-start gap-1.5 text-sm', error ? 'text-red' : 'text-pencil')}>
          {error && <CircleAlert size={15} className="mt-0.75 shrink-0" aria-hidden />}{note}
        </p>
      )}
    </div>
  );
}

/** A problem that belongs to the whole form, not to one field. */
export function FormError({ children }: { children: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-control bg-red-wash px-3.5 py-2.5 text-sm text-red">
      <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}
