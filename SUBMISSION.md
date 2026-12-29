# Submission: Draftroom

| | |
|---|---|
| **Live app** | https://draftroom-wine.vercel.app |
| **Source code** | https://github.com/Mustehsan-Codes/draftroom |
| **Walkthrough video** | The link is in `WALKTHROUGH_URL.txt` |

**To review sharing:** sign in with the demo buttons as Nadia (owner), Tom (editor), Grace (commenter) and Luis (viewer), using a second browser or a private window for the second person. The password is `draftroom-demo` for all four. The [README](README.md) has a five-minute tour.

## What is included

| File | What it is |
|---|---|
| `draftroom-source.zip` | The complete source code, the same as in the repository |
| `README.md` | What it does, how to try it, how to run and test it locally |
| `ARCHITECTURE.md`, `ARCHITECTURE.pdf` | What was prioritized and why, how it works, permissions, data model. The PDF has the same text, with the diagrams drawn. |
| `AI_WORKFLOW.md`, `AI_WORKFLOW.pdf` | How AI was used, what was changed or rejected, how it was verified |
| `SUBMISSION.md` | This file |
| `LIVE_URL.txt` | The address of the live app |
| `WALKTHROUGH_URL.txt` | The link to the video |
| `screenshots/` | The main screens on desktop and phone |

The source also contains `PLAN.md` (scope and order of work) and `IMPLEMENTATION_CHECKLIST.md` (every item with its proof).

## What works end to end

| Requirement | State |
|---|---|
| Create, rename, edit, save, reopen | Complete |
| Headings, bold, italic, underline, lists, and more, on numbered A4 pages | Complete |
| Documents list with sorting, numbered pages, and search that suggests while typing | Complete |
| Import Word, Markdown and text files as new documents, or insert them into an existing one; the original stays attached | Complete |
| Owner, sharing, roles, owned and shared documents kept apart | Complete |
| Text, formatting and access stay after a reload | Complete |
| Live editing with names and cursors | Complete |
| Comments with replies, and suggestions | Complete, with the limit below |
| Version history with preview and restore | Complete |
| Export to PDF and Markdown | Complete, with the limit below |
| Owner, editor, commenter and viewer, checked by the server | Complete |

## What is partial

| Area | What works | What is missing |
|---|---|---|
| Suggestions | Replace or remove selected text in one paragraph; accept, reject, withdraw | A mode in which everything you type becomes a suggestion |
| Import | Headings, lists, links, emphasis, quotes, code | Pictures are left out; a table row becomes one line of text |
| PDF export | Headings, lists, links, quotes, code, alignment, the editor's page size and margins | A page can end a line or two earlier or later than in the editor. Arabic, Hebrew, Chinese and other scripts that the font lacks |
| Offline | Edits are kept and sent once the connection is back | They are lost if the page is closed before that. The browser warns first. |
| Live updates | Text reaches others within about a second | It is a short-interval check on the server, sized for small teams |

**Not built:** tables, pictures, email invitations, password reset, public links, notifications.

**Not checked:** screen readers with a real user, and heavy load. The browser tests run in Chrome's engine. An earlier version also passed in Safari's engine, before the A4 pages, suggestions and numbered lists were added. Page breaks were compared in Chrome, Safari's engine and Firefox.

## With another 2 to 4 hours

1. **Tables and pictures** in the editor and in imports. Real Word files have them, so this is the biggest gap for daily use.
2. **Email:** invitations for people without an account, and password reset.
3. **A suggesting mode** for free typing.
4. **Edits stored in the browser**, so closing the page while offline is safe too.

A WebSocket server for larger groups comes after these. It would read and write the same edit log.
