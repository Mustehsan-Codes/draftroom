import { Avatar } from '@/components/ui/avatar';
import { Tooltip } from '@/components/ui/tooltip';
import type { OpenTab, Person } from '@/shared/contracts';

const SHOWN = 4;

/** Everyone else who has the document open, once each however many tabs they use. */
export function PeopleHere({ tabs, userId }: { tabs: OpenTab[]; userId: string }) {
  const people = [...new Map(tabs.filter((tab) => tab.user.id !== userId).map((tab): [string, Person] => [tab.user.id, tab.user])).values()];
  if (people.length === 0) return null;
  return (
    <ul className="mr-1 flex shrink-0 -space-x-2" aria-label="Also here">
      {people.slice(0, SHOWN).map((person) => (
        <li key={person.id}>
          <Tooltip label={`${person.name} is here`}>
            <span className="block rounded-full ring-2 ring-desk" tabIndex={0} aria-label={`${person.name} is here`}>
              <Avatar name={person.name} color={person.color} size={32} />
            </span>
          </Tooltip>
        </li>
      ))}
      {people.length > SHOWN && <li className="z-10 inline-grid size-8 place-items-center rounded-full bg-ink text-xs font-semibold text-white ring-2 ring-desk">+{people.length - SHOWN}</li>}
    </ul>
  );
}
