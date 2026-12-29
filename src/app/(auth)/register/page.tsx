import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RegisterPage } from '@/features/auth/register-page';
import { safeReturnPath } from '@/features/auth/return-path';
import { currentUser } from '@/server/session';

export const metadata: Metadata = { title: 'Create an account' };

export default async function Page({ searchParams }: PageProps<'/register'>) {
  const returnTo = safeReturnPath((await searchParams).next);
  if (await currentUser()) redirect(returnTo);
  return <RegisterPage returnTo={returnTo} />;
}
