import { restoreDocument } from '@/server/documents/service';
import { route } from '@/server/http/route';

export const POST = route<{ id: string }>(({ user, params }) => restoreDocument(user.id, params.id));
