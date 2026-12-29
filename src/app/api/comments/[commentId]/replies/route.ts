import { readJson, route } from '@/server/http/route';
import { replyToComment } from '@/server/review/comments';
import { replyInput } from '@/shared/contracts';

export const POST = route<{ commentId: string }>(async ({ request, user, params }) => {
  const { body } = await readJson(request, replyInput);
  return Response.json({ id: await replyToComment(user.id, params.commentId, body) }, { status: 201 });
});
