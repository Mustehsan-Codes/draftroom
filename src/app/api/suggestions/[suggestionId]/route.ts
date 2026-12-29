import { readJson, route } from '@/server/http/route';
import { decideSuggestion } from '@/server/review/suggestions';
import { decideSuggestionInput } from '@/shared/contracts';

/** Accepts or rejects. Authors use "rejected" to withdraw their own suggestion. */
export const PATCH = route<{ suggestionId: string }>(async ({ request, user, params }) => {
  const { decision } = await readJson(request, decideSuggestionInput);
  await decideSuggestion(user.id, params.suggestionId, decision);
});
