import { duplicateDocument } from '@/server/documents/service';
import { route } from '@/server/http/route';

export const POST = route<{ id: string }>(async ({ user, params }) =>
  Response.json({ id: await duplicateDocument(user.id, params.id) }, { status: 201 }));
