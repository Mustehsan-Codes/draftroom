'use client';

import { ArrowRight, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ROLE_LABELS } from '@/shared/policy';
import { DEMO_PASSWORD, DEMO_PEOPLE } from '@/shared/product';
import { AuthLayout } from './auth-layout';
import { signIn } from './client';

export function SignInPage({ returnTo }: { returnTo: string }) {
  const [busyWith, setBusyWith] = useState('');
  const [error, setError] = useState('');

  const enter = async (who: string, email: string, password: string) => {
    setBusyWith(who);
    setError('');
    const problem = await signIn(email, password);
    if (problem) {
      setError(problem);
      setBusyWith('');
      return;
    }
    window.location.assign(returnTo);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void enter('form', String(form.get('email')).trim(), String(form.get('password')));
  };

  return (
    <AuthLayout>
      <div className="grid overflow-hidden rounded-panel bg-page shadow-page md:grid-cols-2">
        <section className="p-6 sm:p-8" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title" className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Password" name="password" type="password" autoComplete="current-password" required />
            {error && <p role="alert" className="rounded-control bg-red-wash px-3 py-2 text-sm text-red">{error}</p>}
            <Button type="submit" variant="primary" className="min-h-10 w-full" busy={busyWith === 'form'} disabled={busyWith !== ''}>
              Sign in
            </Button>
          </form>
          <p className="mt-5 text-sm text-pencil">
            New here?{' '}
            <Link className="font-medium text-green underline underline-offset-2" href={`/register?next=${encodeURIComponent(returnTo)}`}>
              Create an account
            </Link>
          </p>
        </section>

        <section className="border-t border-rule bg-rail p-6 sm:p-8 md:border-t-0 md:border-l" aria-labelledby="demo-title">
          <h2 id="demo-title" className="text-lg font-semibold">Or open a demo account</h2>
          <p className="mt-1 text-sm text-pencil">Four people, each with a different role on the same sample documents.</p>
          <ul className="mt-5 space-y-2">
            {DEMO_PEOPLE.map((person) => (
              <li key={person.email}>
                <button
                  type="button"
                  disabled={busyWith !== ''}
                  onClick={() => void enter(person.email, person.email, DEMO_PASSWORD)}
                  className="group flex w-full items-center gap-3 rounded-control border border-rule bg-page p-3 text-left transition-colors enabled:hover:border-green disabled:opacity-60"
                >
                  <Avatar name={person.name} color={person.color} size={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{person.name}, {ROLE_LABELS[person.role].toLowerCase()}</span>
                    <span className="block text-sm text-pencil">{person.about}</span>
                  </span>
                  {busyWith === person.email
                    ? <LoaderCircle size={18} className="animate-spin text-green" aria-hidden />
                    : <ArrowRight size={18} className="text-pencil group-hover:text-green" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AuthLayout>
  );
}
