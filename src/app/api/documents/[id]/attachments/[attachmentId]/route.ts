import { downloadAttachment } from '@/server/files/download';
import { route } from '@/server/http/route';

export const GET = route<{ id: string; attachmentId: string }>(({ user, params }) =>
  downloadAttachment(user.id, params.id, params.attachmentId));
