import { deleteDocumentForever, getDocument, getDocumentWithContent, renameDocument, trashDocument } from '@/server/documents/service';
import { readJson, route } from '@/server/http/route';
import { renameDocumentInput } from '@/shared/contracts';

type Params = { id: string };

export const GET = route<Params>(({ user, params, url }) =>
  url.searchParams.get('content') === '0' ? getDocument(user.id, params.id) : getDocumentWithContent(user.id, params.id));

export const PATCH = route<Params>(async ({ request, user, params }) => {
  const { title } = await readJson(request, renameDocumentInput);
  await renameDocument(user.id, params.id, title);
});

/** Moves to Trash. With `?permanent=1`, deletes a document that is already there. */
export const DELETE = route<Params>(({ user, params, url }) =>
  url.searchParams.get('permanent') === '1' ? deleteDocumentForever(user.id, params.id) : trashDocument(user.id, params.id));
