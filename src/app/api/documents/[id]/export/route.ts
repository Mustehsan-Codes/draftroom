import { z } from 'zod';
import { exportDocument } from '@/server/files/download';
import { readQuery, route } from '@/server/http/route';

const input = z.object({ format: z.enum(['markdown', 'pdf']) });

export const GET = route<{ id: string }>(({ user, params, url }) => exportDocument(user.id, params.id, readQuery(url, input).format));
