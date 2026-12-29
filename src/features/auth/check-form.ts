import { useState, type FormEvent } from 'react';

export const MIN_PASSWORD = 8;

export interface FormProblems {
  name?: string;
  email?: string;
  password?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What a sign-in or registration form still needs, by field. The server checks all of it again. */
export function checkForm({ name, email, password }: { name?: string; email: string; password: string }): FormProblems {
  const registering = name !== undefined;
  const problems: FormProblems = {};
  if (registering && !name) problems.name = 'Enter your name.';
  if (!EMAIL.test(email)) problems.email = email ? 'This doesn’t look like an email address.' : 'Enter your email address.';
  if (!password) problems.password = 'Enter a password.';
  else if (registering && password.length < MIN_PASSWORD) problems.password = `Use at least ${MIN_PASSWORD} characters.`;
  return problems;
}

/** The problems shown beside the fields. Each one goes away as soon as its field is changed. */
export function useProblems() {
  const [problems, setProblems] = useState<FormProblems>({});
  return {
    problems,
    onInput: (event: FormEvent<HTMLFormElement>) => {
      const { name } = event.target as HTMLInputElement;
      setProblems((current) => ({ ...current, [name]: undefined }));
    },
    /** Shows what is wrong and puts the cursor in the first field that needs attention. True when there is nothing to fix. */
    passes: (form: HTMLFormElement, found: FormProblems): boolean => {
      setProblems(found);
      const [first] = Object.keys(found);
      if (first) (form.elements.namedItem(first) as HTMLInputElement | null)?.focus();
      return !first;
    },
  };
}
