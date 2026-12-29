import type { JSONContent } from '@tiptap/core';

/** The fictional project behind the demo accounts: a clinic group replacing its phone-only booking. */

type Inline = string | JSONContent;

const styled = (type: string) => (text: string): JSONContent => ({ type: 'text', text, marks: [{ type }] });
const bold = styled('bold');
const italic = styled('italic');
const underline = styled('underline');
const link = (text: string, href: string): JSONContent => ({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] });

const inline = (parts: Inline[]): JSONContent[] => parts.map((part) => (typeof part === 'string' ? { type: 'text', text: part } : part));
const p = (...parts: Inline[]): JSONContent => ({ type: 'paragraph', content: inline(parts) });
const heading = (level: number) => (text: string): JSONContent => ({ type: 'heading', attrs: { level }, content: inline([text]) });
const [h1, h2, h3] = [heading(1), heading(2), heading(3)];
const list = (type: 'bulletList' | 'orderedList') => (...items: Inline[][]): JSONContent =>
  ({ type, content: items.map((item) => ({ type: 'listItem', content: [p(...item)] })) });
const bullets = list('bulletList');
const numbers = list('orderedList');
const document = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content });

const goal = h2('What we want');
const problem = p('Patients can only book by phone, and one call in four isn’t answered on Monday mornings.');

export const BRIEF_FIRST_DRAFT = document(
  h1('Booking relaunch'),
  problem,
  goal,
  bullets(['Let patients book online.'], ['Reduce missed appointments.']),
);

export const BRIEF = document(
  h1('Booking relaunch'),
  problem,
  p('This brief covers the first release for all ', bold('three clinics'), '. It is the reference for scope: if something isn’t here, we talk about it before building it.'),
  goal,
  bullets(
    [bold('Booking: '), 'a patient can choose a clinic, a time and a reason for the visit in under two minutes.'],
    [bold('Reminders: '), 'everyone gets a text message the day before, with a link to cancel.'],
    [bold('Front desk: '), 'staff see online and phone bookings in the same calendar.'],
  ),
  h2('How we will know it works'),
  numbers(
    ['Unanswered calls on Monday mornings fall by half within eight weeks.'],
    ['Missed appointments fall from 11% to 7%.'],
    ['Reception staff at each clinic say it saves them time.'],
  ),
  h2('Not in this release'),
  p('Payments, repeat prescriptions and video visits. They are ', italic('worth doing'), ', but each one needs its own approval.'),
  h3('Dates'),
  p('Trial at the Marlow Road clinic from 18 January. All clinics from ', underline('8 February'), '.'),
  p('Accessibility requirements follow ', link('WCAG 2.2 AA', 'https://www.w3.org/TR/WCAG22/'), '.'),
);

export const WEEKLY_NOTES = document(
  h1('Weekly notes'),
  h2('Decided'),
  bullets(
    ['Text reminders go out at 4 pm, not in the evening.'],
    ['The trial starts with one doctor’s calendar, then the whole clinic.'],
  ),
  h2('Still open'),
  bullets(['Who answers replies to the reminder message?'], ['Can we import last year’s bookings, or do we start empty?']),
  h2('Next week'),
  numbers(['Tom shows the booking page to the Marlow Road team.'], ['Grace collects questions from reception.'], ['Nadia confirms the trial date.']),
);

export const INTERVIEW_QUESTIONS = document(
  h1('Interview questions for reception staff'),
  p('Thirty minutes each. Ask to see the screen while they work.'),
  numbers(
    ['Walk me through the last booking you took.'],
    ['What do you write down that the system has no place for?'],
    ['Which calls take longest, and why?'],
    ['What would make you stop using a new booking page?'],
  ),
);

export const RELEASE_CHECKLIST = document(
  h1('Release checklist'),
  p('Run through this before every release. Stop at the first ', bold('no'), '.'),
  numbers(
    ['Tests pass on the main branch.'],
    ['Bookings made during the release are kept.'],
    ['Someone at the clinic knows it is happening.'],
    ['We can go back to the previous version within five minutes.'],
  ),
);
