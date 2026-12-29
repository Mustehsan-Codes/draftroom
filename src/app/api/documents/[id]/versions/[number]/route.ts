import { route } from '@/server/http/route';
import { getVersion } from '@/server/versions/service';
import { versionNumber } from '@/shared/contracts';

export const GET = route<{ id: string; number: string }>(({ user, params }) =>
  getVersion(user.id, params.id, versionNumber.parse(params.number)));
