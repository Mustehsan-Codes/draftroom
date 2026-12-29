import type { Metadata } from 'next';
import { Dashboard } from '@/features/dashboard/dashboard';
import { requireUser } from '@/server/session';
import { DOCUMENT_VIEWS } from '@/shared/contracts';

export const metadata: Metadata = { title: 'Documents' };

export default async function DocumentsPage({ searchParams }: PageProps<'/documents'>) {
  const user = await requireUser('/documents');
  const requested = (await searchParams).view;
  const view = DOCUMENT_VIEWS.find((name) => name === requested) ?? 'all';
  return <Dashboard key={view} user={user} view={view} />;
}
