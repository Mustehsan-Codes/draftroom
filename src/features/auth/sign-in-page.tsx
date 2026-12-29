'use client';

import { ArrowRight, LoaderCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { usePreloadedEditor } from '@/features/editor/editor-loader';
import { ROLE_LABELS } from '@/shared/policy';
import { DEMO_PASSWORD, DEMO_PEOPLE } from '@/shared/product';
import { AuthLayout } from './auth-layout';
import { checkForm, useProblems } from './check-form';
import { signIn } from './client';
import { useEnter } from './use-enter';

export function SignInPage({ returnTo }: { returnTo: string }) {
  usePreloadedEditor();
  const enterApp = useEnter(returnTo);
  const [busyWith, setBusyWith] = useState('');
  const [error, setError] = useState('');
  const { problems, onInput, passes } = useProblems();

  const enter = async (who: string, email: string, password: string) => {
    setBusyWith(who);
    setError('');
    const problem = await signIn(email, password);
    if (problem) {
      setError(problem);
      setBusyWith('');
      return;
    }
    enterApp();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
    if (!passes(event.currentTarget, checkForm(values))) return;
    void enter('form', values.email, values.password);
  };

  return (
    <AuthLayout question="New here?" other={{ label: 'Create account', href: `/register?next=${encodeURIComponent(returnTo)}` }}>
      <div className="grid grid-cols-1 overflow-hidden rounded-dialog bg-page shadow-page md:grid-cols-[1fr_1.05fr]">
        <section className="p-6 sm:p-10" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title" className="text-2xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-pencil">Sign in to open your documents.</p>
          <form onSubmit={submit} onInput={onInput} noValidate className="mt-7 space-y-5">
            <Field label="Email" name="email" type="email" autoComplete="email" placeholder="name@example.com" error={problems.email} />
            <Field label="Password" name="password" type="password" autoComplete="current-password" error={problems.password} />
            {error && <FormError>{error}</FormError>}
            <Button type="submit" variant="primary" className="min-h-11 w-full" busy={busyWith === 'form'} disabled={busyWith !== ''}>
              {busyWith === 'form' ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </section>

        <section className="border-t border-rule bg-rail p-6 sm:p-10 md:border-t-0 md:border-l" aria-labelledby="demo-title">
          <h2 id="demo-title" className="text-lg font-semibold tracking-tight">Or try a demo account</h2>
          <p className="mt-1 text-sm text-pencil">One click, no password. Each person has a different role on the same documents.</p>
          <ul className="mt-6 space-y-2.5">
            {DEMO_PEOPLE.map((person) => (
              <li key={person.email}>
                <button
                  type="button"
                  disabled={busyWith !== ''}
                  aria-label={`${person.name}, ${ROLE_LABELS[person.role].toLowerCase()}. ${person.about}`}
                  onClick={() => void enter(person.email, person.email, DEMO_PASSWORD)}
                  className="group flex w-full items-center gap-3.5 rounded-panel border border-rule bg-page p-3.5 text-left shadow-raised transition enabled:hover:border-green/50 enabled:hover:shadow-page disabled:opacity-60"
                >
                  <Avatar name={person.name} color={person.color} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-medium">{person.name} <Badge tone={person.role === 'owner' ? 'green' : 'plain'}>{ROLE_LABELS[person.role]}</Badge></span>
                    <span className="mt-0.5 block text-sm text-pencil">{person.about}</span>
                  </span>
                  {busyWith === person.email
                    ? <LoaderCircle size={18} className="animate-spin text-green" aria-hidden />
                    : <ArrowRight size={18} className="text-pencil transition-transform group-hover:translate-x-0.5 group-hover:text-green" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AuthLayout>
  );
}
