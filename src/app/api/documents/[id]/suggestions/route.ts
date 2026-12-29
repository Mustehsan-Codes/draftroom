import { readJson, route } from '@/server/http/route';
import { addSuggestion, listSuggestions } from '@/server/review/suggestions';
import { createSuggestionInput } from '@/shared/contracts';

type Params = { id: string };

export const GET = route<Params>(({ user, params }) => listSuggestions(user.id, params.id));

export const POST = route<Params>(async ({ request, user, params }) =>
  Response.json({ id: await addSuggestion(user.id, params.id, await readJson(request, createSuggestionInput)) }, { status: 201 }));
