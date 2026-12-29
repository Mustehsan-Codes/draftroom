import { syncDocument } from '@/server/documents/live';
import { readJson, route } from '@/server/http/route';
import { syncInput } from '@/shared/contracts';
import { LIMITS } from '@/shared/product';

export const POST = route<{ id: string }>(async ({ request, user, params }) =>
  syncDocument(user, params.id, await readJson(request, syncInput, LIMITS.updateBytes * 1.5)));
