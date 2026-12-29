import { createAuthClient } from 'better-auth/client';

const client = createAuthClient();

interface AuthError {
  status?: number;
  message?: string;
}

function explain(error: AuthError): string {
  if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.';
  if (error.status === 401) return 'That email and password don’t match an account.';
  return error.message ?? 'Can’t reach the server. Check your connection.';
}

/** Each returns a message to show, or null when it worked. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await client.signIn.email({ email, password });
  return error && explain(error);
}

export async function register(name: string, email: string, password: string): Promise<string | null> {
  const { error } = await client.signUp.email({ name, email, password });
  return error && explain(error);
}

export async function signOut(): Promise<void> {
  await client.signOut();
  // A full load drops everything this account had on screen or in memory.
  window.location.assign('/sign-in');
}
