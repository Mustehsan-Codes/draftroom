import { readJson, route } from '@/server/http/route';
import { deleteComment, updateComment } from '@/server/review/comments';
import { updateCommentInput } from '@/shared/contracts';

type Params = { commentId: string };

export const PATCH = route<Params>(async ({ request, user, params }) =>
  updateComment(user.id, params.commentId, await readJson(request, updateCommentInput)));

export const DELETE = route<Params>(({ user, params }) => deleteComment(user.id, params.commentId));
