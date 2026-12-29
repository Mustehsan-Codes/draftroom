'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { usePreloadedEditor } from '@/features/editor/editor-loader';
import { AuthLayout } from './auth-layout';
import { checkForm, MIN_PASSWORD, useProblems } from './check-form';
import { register } from './client';
import { useEnter } from './use-enter';

export function RegisterPage({ returnTo }: { returnTo: string }) {
  usePreloadedEditor();
  const enterApp = useEnter(returnTo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { problems, onInput, passes } = useProblems();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = { name: String(form.get('name')).trim(), email: String(form.get('email')).trim(), password: String(form.get('password')) };
    if (!passes(event.currentTarget, checkForm(values))) return;
    setBusy(true);
    setError('');
    const problem = await register(values.name, values.email, values.password);
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    enterApp();
  };

  return (
    <AuthLayout question="Already registered?" other={{ label: 'Sign in', href: `/sign-in?next=${encodeURIComponent(returnTo)}` }}>
      <section className="mx-auto w-full max-w-md rounded-dialog bg-page p-6 shadow-page sm:p-10" aria-labelledby="register-title">
        <h1 id="register-title" className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="mt-1 text-pencil">Free, and ready to write in a moment.</p>
        <form onSubmit={(event) => void submit(event)} onInput={onInput} noValidate className="mt-7 space-y-5">
          <Field label="Name" name="name" autoComplete="name" maxLength={80} error={problems.name} hint="Shown beside your comments and edits." />
          <Field label="Email" name="email" type="email" autoComplete="email" placeholder="name@example.com" error={problems.email} />
          <Field label="Password" name="password" type="password" autoComplete="new-password" maxLength={128} error={problems.password} hint={`At least ${MIN_PASSWORD} characters.`} />
          {error && <FormError>{error}</FormError>}
          <Button type="submit" variant="primary" className="min-h-11 w-full" busy={busy}>{busy ? 'Creating your account…' : 'Create account'}</Button>
        </form>
      </section>
    </AuthLayout>
  );
}
