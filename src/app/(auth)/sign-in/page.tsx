import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInPage } from '@/features/auth/sign-in-page';
import { safeReturnPath } from '@/features/auth/return-path';
import { currentUser } from '@/server/session';

export const metadata: Metadata = { title: 'Sign in' };

export default async function Page({ searchParams }: PageProps<'/sign-in'>) {
  const returnTo = safeReturnPath((await searchParams).next);
  if (await currentUser()) redirect(returnTo);
  return <SignInPage returnTo={returnTo} />;
}
