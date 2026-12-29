import { db } from '@/server/db/client';
import { listDocuments } from '@/server/documents/service';
import { createDocument } from '@/server/documents/store';
import { readJson, readQuery, route } from '@/server/http/route';
import { createDocumentInput, listDocumentsInput } from '@/shared/contracts';

export const GET = route(({ user, url }) => listDocuments(user.id, readQuery(url, listDocumentsInput)));

export const POST = route(async ({ request, user }) => {
  const { title } = await readJson(request, createDocumentInput);
  const id = await createDocument(db(), { ownerId: user.id, title });
  return Response.json({ id }, { status: 201 });
});
