import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getCaller, type Caller } from './auth';

export const currentUser = async (): Promise<Caller | null> => getCaller(await headers());

/** For pages: sends visitors who aren't signed in to the sign-in page, and back here afterwards. */
export async function requireUser(returnTo: string): Promise<Caller> {
  return (await currentUser()) ?? redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
}
