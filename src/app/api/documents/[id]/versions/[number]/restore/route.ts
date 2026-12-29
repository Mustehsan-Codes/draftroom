import { route } from '@/server/http/route';
import { restoreVersion } from '@/server/versions/service';
import { versionNumber } from '@/shared/contracts';

export const POST = route<{ id: string; number: string }>(async ({ user, params }) =>
  ({ number: await restoreVersion(user.id, params.id, versionNumber.parse(params.number)) }));
