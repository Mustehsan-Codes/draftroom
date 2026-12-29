import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const inputStyle = 'min-h-10 w-full rounded-control border border-rule bg-page px-3 text-[0.9375rem] placeholder:text-pencil';

type FieldProps = ComponentProps<'input'> & { label: string; error?: string; hint?: string };

export function Field({ label, error, hint, className, ...props }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className={cn(inputStyle, error && 'border-red')}
        {...props}
      />
      {note && <p id={`${id}-note`} className={cn('mt-1 text-sm', error ? 'text-red' : 'text-pencil')}>{note}</p>}
    </div>
  );
}
