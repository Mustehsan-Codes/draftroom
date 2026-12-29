import { importDocument } from '@/server/files/import';
import { route } from '@/server/http/route';
import { uploadedFile } from '@/server/http/upload';

/** Creates a document from one uploaded .docx, .md or .txt file. */
export const POST = route(async ({ request, user }) => Response.json(await importDocument(user.id, await uploadedFile(request)), { status: 201 }));
