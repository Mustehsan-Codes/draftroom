import { readJson, route } from '@/server/http/route';
import { addComment, listComments } from '@/server/review/comments';
import { createCommentInput } from '@/shared/contracts';

type Params = { id: string };

export const GET = route<Params>(({ user, params }) => listComments(user.id, params.id));

export const POST = route<Params>(async ({ request, user, params }) =>
  Response.json({ id: await addComment(user.id, params.id, await readJson(request, createCommentInput)) }, { status: 201 }));
