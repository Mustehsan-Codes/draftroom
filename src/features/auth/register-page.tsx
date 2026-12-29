'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { AuthLayout } from './auth-layout';
import { register } from './client';

const MIN_PASSWORD = 8;

export function RegisterPage({ returnTo }: { returnTo: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const tooShort = password.length < MIN_PASSWORD;
    setPasswordError(tooShort ? `Use at least ${MIN_PASSWORD} characters.` : '');
    if (tooShort) return;
    setBusy(true);
    setError('');
    const problem = await register(String(form.get('name')).trim(), String(form.get('email')).trim(), password);
    if (problem) {
      setError(problem);
      setBusy(false);
      return;
    }
    window.location.assign(returnTo);
  };

  return (
    <AuthLayout>
      <section className="mx-auto max-w-md rounded-panel bg-page p-6 shadow-page sm:p-8" aria-labelledby="register-title">
        <h1 id="register-title" className="text-2xl font-semibold tracking-tight">Create an account</h1>
        <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-4">
          <Field label="Name" name="name" autoComplete="name" maxLength={80} required pattern=".*\S.*" hint="Shown beside your comments and edits." />
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <Field
            label="Password" name="password" type="password" autoComplete="new-password" maxLength={128} required
            error={passwordError || undefined} hint={`At least ${MIN_PASSWORD} characters.`}
          />
          {error && <p role="alert" className="rounded-control bg-red-wash px-3 py-2 text-sm text-red">{error}</p>}
          <Button type="submit" variant="primary" className="min-h-10 w-full" busy={busy}>Create account</Button>
        </form>
        <p className="mt-5 text-sm text-pencil">
          Already registered?{' '}
          <Link className="font-medium text-green underline underline-offset-2" href={`/sign-in?next=${encodeURIComponent(returnTo)}`}>Sign in</Link>
        </p>
      </section>
    </AuthLayout>
  );
}
