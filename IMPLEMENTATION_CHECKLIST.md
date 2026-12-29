# Implementation checklist

An item is ticked only when its interface, logic, stored data and permission check work, with the proof named beside it.

- **Unit** and **integration** proofs are files in `tests/` (`npm test`). **Browser** proofs are files in `e2e/` (`npm run e2e`).
- **M** marks what the assignment asks for, **B** marks additions.

## Foundation

| | | Item | Proof |
|---|---|---|---|
| [x] | M | Strict TypeScript, lint, pinned versions | `npm run typecheck`, `npm run lint` |
| [x] | M | Database created from empty by migrations | Every test run and every deployment starts this way |
| [x] | M | Register, sign in, sign out, protected pages | `auth.test.ts`, `journey.spec.ts` |
| [x] | M | Expiring sessions, protected cookies, origin check, sign-in limit | `auth.test.ts`, `access.test.ts` |
| [x] | M | Four demo accounts, safe to add again | Runs on every deployment; used by every browser test |
| [x] | M | One permission table | `policy.test.ts` checks every role with every action |
| [x] | M | Public deployment | https://draftroom-wine.vercel.app |

## Documents and editor

| | | Item | Proof |
|---|---|---|---|
| [x] | M | Create, rename, reopen | `journey.spec.ts` |
| [x] | M | Trash, restore, delete forever after confirming | `documents.test.ts`, `journey.spec.ts` |
| [x] | M | Copy a document | `documents.test.ts`, `journey.spec.ts` |
| [x] | M | Search in titles and text, words in any order, suggestions while typing, a "no matches" state | `documents.test.ts`, `pages.spec.ts`, `journey.spec.ts` |
| [x] | M | Own, shared and deleted documents apart; owner, dates and access shown | `documents.test.ts`, screenshots |
| [x] | B | Grid and list, sorting by column, numbered pages with Previous and Next | `documents.test.ts`, `pages.spec.ts` |
| [x] | B | A4 pages with a gap and page numbers, the same page in the PDF | `pages.spec.ts` checks every word against the page edges |
| [x] | M | Loading, empty and error states | Looked at in the browser; empty and error states also in `journey.spec.ts` |
| [x] | M | Bold, italic, underline, three heading levels, lists, alignment, links | `controls.spec.ts`; `documents.test.ts` stores and reads them back |
| [x] | M | Undo, redo, clear formatting, keyboard shortcuts | `controls.spec.ts` uses every formatting control; `accessibility.spec.ts` |
| [x] | M | Word and character count, toolbar on selected text | `journey.spec.ts`, `together.spec.ts` |
| [x] | M | Saves by itself, with a status and time | `document-session.test.ts`, `journey.spec.ts` |
| [x] | M | Retries after a failure, warns before unsaved text is lost | `document-session.test.ts`, `together.spec.ts` |
| [x] | M | Late and repeated saves do no harm | `documents.test.ts` |
| [x] | M | Text and formatting intact after a reload and a server restart | `journey.spec.ts`, `restart.spec.ts` |

## Sharing

| | | Item | Proof |
|---|---|---|---|
| [x] | M | Find a person by name without revealing their address; give, change and remove access | `access.test.ts`, `journey.spec.ts`, `together.spec.ts` |
| [x] | M | Owner, people and roles shown | `journey.spec.ts`, screenshots |
| [x] | M | Every role enforced by the server | `access.test.ts` sends every operation as every kind of person |
| [x] | M | Shared documents appear for the other person | `documents.test.ts`, `journey.spec.ts` |
| [x] | M | Strangers get "not found" on every route | `access.test.ts` |
| [x] | M | Nobody can raise their own role | `access.test.ts` |

## Files

| | | Item | Proof |
|---|---|---|---|
| [x] | M | Import text, Markdown and Word | `files.test.ts`, `journey.spec.ts` |
| [x] | M | File picker, drag and drop, progress, clear errors | `journey.spec.ts`, `controls.spec.ts` |
| [x] | M | Name, content and size checked; scripts and unsafe links removed | `files.test.ts` |
| [x] | M | Supported types stated in the interface and the README | Import dialog, [README](README.md#files) |
| [x] | B | Original file kept and downloadable | `files.test.ts` |
| [x] | B | Insert a file into an existing document; the original stays attached | `files.test.ts`, `access.test.ts`, `journey.spec.ts` |
| [x] | B | Export to Markdown and PDF, safe file names, empty documents | `files.test.ts`, `journey.spec.ts` |

## Working together

| | | Item | Proof |
|---|---|---|---|
| [x] | B | Two people type at once and end with the same text, on two servers | `together.spec.ts`, `text-slots.test.ts` |
| [x] | B | Names, avatars and cursors of people present | `live.test.ts`, `together.spec.ts` |
| [x] | B | Reconnects and catches up | `live.test.ts`, `together.spec.ts` |
| [x] | B | A changed or removed role applies while the document is open | `live.test.ts`, `together.spec.ts` |
| [x] | B | Delay measured on the public site | `npm run measure:live`, result in [ARCHITECTURE.md](ARCHITECTURE.md#live-editing) |
| [x] | B | Comments, replies, resolving, counts, limited by role | `review.test.ts`, `together.spec.ts` |
| [x] | B | Suggestions: pending, accepted, rejected, withdrawn | `review.test.ts`, `together.spec.ts` |
| [x] | B | Versions: automatic and named, opened and restored | `review.test.ts`, `documents.test.ts`, `together.spec.ts` |

## Quality and delivery

| | | Item | Proof |
|---|---|---|---|
| [x] | M | All tests and the production build pass | `npm test`, `npm run build`, `npm run e2e` |
| [x] | M | Desktop, tablet and phone | Main screens looked at in 1440, 820 and 390 pixels; `phone.spec.ts` |
| [x] | M | Accessibility scans and keyboard use | `accessibility.spec.ts` |
| [x] | M | No secrets in the repository | Settings files are ignored; history searched for keys and database addresses |
| [~] | M | The browser tests on the public site | `E2E_URL=https://draftroom-wine.vercel.app npm run e2e`, all but `restart.spec.ts`, which has to stop a server. What they found was fixed; the full set has not passed there in one run since the last changes. |
| [x] | M | README, architecture, AI workflow and submission notes | This repository |
| [ ] | M | Walkthrough video | See `WALKTHROUGH_URL.txt` |

## Running at no cost

| | Item |
|---|---|
| [x] | Hosting on Vercel's Hobby plan, database on Neon's Free plan |
| [x] | No card, trial, subscription or paid service |
| [x] | Demo accounts, saving and all features work on the public site |
