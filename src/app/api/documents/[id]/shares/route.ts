import { readJson, route } from '@/server/http/route';
import { listCollaborators, shareDocument } from '@/server/sharing/service';
import { addShareInput } from '@/shared/contracts';

type Params = { id: string };

export const GET = route<Params>(({ user, params }) => listCollaborators(user.id, params.id));

export const POST = route<Params>(async ({ request, user, params }) => {
  const input = await readJson(request, addShareInput);
  await shareDocument(user.id, params.id, input.userId, input.role);
  return new Response(null, { status: 201 });
});
