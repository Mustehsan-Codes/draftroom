import { readJson, route } from '@/server/http/route';
import { listVersions, saveVersion } from '@/server/versions/service';
import { createVersionInput } from '@/shared/contracts';

type Params = { id: string };

export const GET = route<Params>(({ user, params }) => listVersions(user.id, params.id));

export const POST = route<Params>(async ({ request, user, params }) => {
  const { label } = await readJson(request, createVersionInput);
  return Response.json({ number: await saveVersion(user.id, params.id, label) }, { status: 201 });
});
