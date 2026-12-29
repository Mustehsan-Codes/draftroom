import { readJson, route } from '@/server/http/route';
import { changeRole, removeAccess } from '@/server/sharing/service';
import { changeShareInput } from '@/shared/contracts';

type Params = { id: string; person: string };

export const PATCH = route<Params>(async ({ request, user, params }) => {
  const { role } = await readJson(request, changeShareInput);
  await changeRole(user.id, params.id, params.person, role);
});

export const DELETE = route<Params>(({ user, params }) => removeAccess(user.id, params.id, params.person));
