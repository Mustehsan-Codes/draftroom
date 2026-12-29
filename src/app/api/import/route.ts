import { importDocument } from '@/server/files/import';
import { ApiError, tooLarge } from '@/server/http/errors';
import { route } from '@/server/http/route';
import { LIMITS } from '@/shared/product';

/** Creates a document from one uploaded .docx, .md or .txt file. */
export const POST = route(async ({ request, user }) => {
  // Refused before reading the body. The form wrapping adds a little to the file's own size.
  if (Number(request.headers.get('content-length') ?? 0) > LIMITS.importBytes + 64 * 1024) throw tooLarge('Files can be up to 4 MB.');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw new ApiError(400, 'no_file', 'Choose a file to import.');
  return Response.json(await importDocument(user.id, file), { status: 201 });
});
