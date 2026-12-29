import { readQuery, route } from '@/server/http/route';
import { searchPeople } from '@/server/sharing/service';
import { peopleSearchInput } from '@/shared/contracts';

export const GET = route(({ user, url }) => searchPeople(user.id, readQuery(url, peopleSearchInput).query));
