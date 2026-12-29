import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EditorLoader } from '@/features/editor/editor-loader';
import { openDocument } from '@/server/documents/service';
import { ApiError } from '@/server/http/errors';
import { requireUser } from '@/server/session';

export const metadata: Metadata = { title: 'Document' };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function DocumentPage({ params }: PageProps<'/documents/[id]'>) {
  const { id } = await params;
  const user = await requireUser(`/documents/${id}`);
  if (!UUID.test(id)) notFound();
  const opened = await openDocument(user.id, id).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return <EditorLoader key={id} user={user} {...opened} />;
}
