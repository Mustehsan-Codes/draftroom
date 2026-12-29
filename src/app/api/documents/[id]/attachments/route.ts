import { attachFile } from '@/server/files/import';
import { route } from '@/server/http/route';
import { uploadedFile } from '@/server/http/upload';

/** Keeps a .docx, .md or .txt file with the document and returns its content, for the editor to insert. */
export const POST = route<{ id: string }>(async ({ request, user, params }) =>
  Response.json(await attachFile(user.id, params.id, () => uploadedFile(request)), { status: 201 }));
