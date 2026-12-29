import { z } from 'zod';
import { openStream } from '@/server/documents/live';
import { route } from '@/server/http/route';

export const maxDuration = 300;

const lastSeen = z.coerce.number().int().min(0).catch(0);

/** Live edits, open tabs and change notices, as server-sent events. A reconnecting browser reports the last edit it saw. */
export const GET = route<{ id: string }>(({ request, user, params, url }) =>
  openStream(user, params.id, lastSeen.parse(request.headers.get('last-event-id') ?? url.searchParams.get('since')), request.signal));
