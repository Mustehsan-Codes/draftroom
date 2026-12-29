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

/** Long enough to fill more than two pages. */
export const ROLLOUT_PLAN = document(
  h1('Rollout plan'),
  p('This plan covers the move from phone-only booking to online booking at all three clinics. It follows the project brief, and is updated every Friday after the team call.'),
  h2('Who does what'),
  bullets(
    [bold('Nadia'), ' decides on scope and dates, and speaks for the project to the clinic managers.'],
    [bold('Tom'), ' builds and releases. He is the first person to call when something technical breaks.'],
    [bold('Grace'), ' trains the front desks and collects their questions during the trial.'],
    [bold('Luis'), ' speaks for the clinics and approves the texts that patients will read.'],
  ),
  h2('Step 1: trial at Marlow Road'),
  p('The trial starts on 18 January and runs for three weeks. Marlow Road is the smallest clinic, with two doctors and one front desk, so a problem there affects the fewest people. Patients can keep booking by phone the whole time.'),
  h3('Before the trial'),
  numbers(
    ['Copy two weeks of real appointments into the new calendar, and compare it with the old one line by line.'],
    ['Book, move and cancel ten appointments from a phone, a tablet and an old laptop.'],
    ['Show the front desk how to find an online booking, and let them do it once themselves.'],
    ['Put a sheet next to the phone with the three questions patients are most likely to ask.'],
  ),
  h3('During the trial'),
  p('Grace is at the front desk on the first two mornings. After that, the team has a short call every day at 5 pm. We talk about the bookings of that day, the calls that came in about them, and anything the front desk had to correct by hand.'),
  p('If the calendar and the appointments don’t match, we stop online booking, go back to the phone, and find the cause before we continue. ', bold('Nobody needs permission to do this.')),
  h3('We continue when'),
  bullets(
    ['no patient has arrived for an appointment that the clinic didn’t know about,'],
    ['at least one booking in four was made online, and'],
    ['the front desk would rather keep the new calendar than go back.'],
  ),
  h2('Step 2: Station Street and Eastgate'),
  p('Both clinics start on 8 February. Station Street works like Marlow Road, so we expect few surprises. Eastgate uses a different calendar and shares a doctor with Station Street on Thursdays, so the same hour must never be offered twice.'),
  numbers(
    ['Import the Eastgate calendar on the weekend of 30 January, when the clinic is closed.'],
    ['Check all Thursdays until the end of March by hand.'],
    ['Keep both calendars open for one week, and compare them every evening.'],
  ),
  h2('Step 3: the first month'),
  p('For four weeks after the start, every change to the booking page waits for a Tuesday morning. That leaves time to notice a problem before Monday, the busiest day.'),
  p('We look at three numbers every Friday: calls that weren’t answered, appointments that were missed, and bookings that the front desk had to correct. They go into the weekly notes, so everyone sees the same ones.'),
  h2('What could go wrong'),
  bullets(
    [bold('Patients don’t notice the new page. '), 'The phone menu mentions it, and the front desk gives out a card with the address.'],
    [bold('Text reminders arrive late. '), 'They go out at 4 pm, and someone checks the list of failed messages at 5.'],
    [bold('The internet fails at a clinic. '), 'Each front desk prints the next day’s appointments before closing.'],
  ),
  h2('After the rollout'),
  p('When all three clinics have worked this way for eight weeks, we compare the results with the goals in the project brief and decide together what comes next. Payments and repeat prescriptions are the two requests we have heard most often.'),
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
