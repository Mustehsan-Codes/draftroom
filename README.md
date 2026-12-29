# Draftroom

A document editor for small teams: write together, share with roles, comment, suggest changes and go back to earlier versions.

**Live: https://draftroom-wine.vercel.app**

![A project brief open in the editor, with a comment and a suggested change in the review panel](docs/screenshots/editor-review.png)

## Try it

The sign-in page has a button for each demo account, so no password is needed. They all share the same sample documents.

| Person | Email | Role on "Booking relaunch: project brief" |
|---|---|---|
| Nadia Rahman | `nadia@draftroom.test` | Owner |
| Tom Becker | `tom@draftroom.test` | Editor |
| Grace Okafor | `grace@draftroom.test` | Commenter |
| Luis Ortega | `luis@draftroom.test` | Viewer |

If you prefer to type it, the password is `draftroom-demo`. You can also register your own account.

### Five-minute tour

1. Sign in as **Nadia** and select **New document**. Type, use a heading and a list, and watch "Saved" appear at the top. Reload the page: everything is still there.
2. Select **Share**, set the role to **Editor**, type "Tom" and pick him from the suggestions.
3. In a **second browser or a private window**, sign in as **Tom**. The document is under **Shared with me**. Open it next to Nadia's window and type in both.
4. Open "Booking relaunch: rollout plan" to see a longer document on A4 pages. Then open "Booking relaunch: project brief" as **Grace**. She can't edit, but can select text and comment or suggest a change. Nadia accepts the suggestion in the **Review** panel.
5. Open the same document as **Luis**. He can read and export, and doesn't see comments.
6. As Nadia, open **Version history**, look at "First draft" and restore it. Nothing is lost: the text you replaced is saved as a version too.
7. On the documents page, select **Import** and drop in a Word file. In an open document, **Insert a file** in the toolbar adds one below your cursor. Then export it from the editor as PDF or Markdown.

## What it does

- **Write** on A4 pages with page numbers: headings, bold, italic, underline, strikethrough, lists, quotes, links, alignment, code, undo and redo. Edits save by themselves and survive a lost connection while the page stays open.
- **Organize:** your documents and shared ones, as a grid or as a sortable list with numbered pages, copies, and a Trash you can restore from. Search suggests while you type, looks in titles and text, and takes words in any order.
- **Share:** four roles, checked by the server on every request. Changing or removing access takes effect while the document is open.
- **Together:** other people's text, names and cursors appear as they type.
- **Review:** comments with replies, and suggestions that an owner or editor accepts or rejects.
- **History:** automatic and named versions, preview and restore.

What is partial or left out, and what would come next, is in [SUBMISSION.md](SUBMISSION.md).

### Files

| | Types | Notes |
|---|---|---|
| Import | Word (`.docx`), Markdown (`.md`), plain text (`.txt`), up to 4 MB | Becomes a new document, or is inserted into one you have open (**Insert a file** in the toolbar). The original stays attached to the document and can be downloaded from the Export menu. Pictures are left out, and each table row becomes a line of text. Old `.doc` files are not supported. |
| Export | PDF, Markdown | The PDF has the editor's page size, margins and text sizes. Its font covers Latin, Greek and Cyrillic scripts, but not Arabic, Hebrew or Chinese. Markdown has no text alignment, so that is lost. |

## Run it locally

You need Node.js 22.12 or newer and a Postgres database (15 or newer). With Docker, this starts one that matches the example settings:

```bash
docker run -d --name draftroom-db -p 5432:5432 -e POSTGRES_USER=draftroom -e POSTGRES_PASSWORD=draftroom -e POSTGRES_DB=draftroom postgres:18
```

Without Docker, any Postgres works, including a free one from [Neon](https://neon.com): put its address in `.env.local`.

```bash
git clone https://github.com/Mustehsan-Codes/draftroom.git
cd draftroom
npm ci
cp .env.example .env.local     # Windows: copy .env.example .env.local
npm run db:migrate
npm run db:seed                # demo people and sample documents
npm run dev                    # http://localhost:3000
```

## Tests

| Command | What it checks |
|---|---|
| `npm test` | 158 unit and integration tests. They call the real API handlers against Postgres running inside the test process, so nothing needs installing. |
| `npm run e2e` | 23 browser tests against the production build, on **two copies of the app sharing one database**. Includes accessibility scans, a phone and a server restart. |
| `npm run lint`, `npm run typecheck` | Code style and types |
| `npm run measure:live -- <address>` | How long an edit takes to reach another person's screen |

The browser tests need `npm run build`, `npx playwright install chromium` and an empty Postgres. This one matches their default address; set `E2E_DATABASE_URL` to use another:

```bash
docker run -d --name draftroom-e2e -p 5433:5432 -e POSTGRES_USER=draftroom -e POSTGRES_DB=draftroom_e2e -e POSTGRES_HOST_AUTH_METHOD=trust postgres:18
```

With `E2E_URL=https://…` they run against a deployed copy instead, and with `E2E_BROWSER=webkit` or `firefox` in Safari's engine or Firefox. GitHub Actions runs lint, type checks, unit tests, the build and the browser tests on every push.

## Deploy

The app is one Next.js project and one Postgres database. The live copy runs on Vercel's Hobby plan and Neon's Free plan; neither asked for a payment card.

1. Create a Postgres database (on Neon: a free project).
2. Import the repository in Vercel and set three variables from `.env.example`: `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct) and `BETTER_AUTH_SECRET`.
3. Deploy. The build creates the tables and adds the demo accounts if they are missing.

`npm run db:reset-demo` puts the demo documents back to how they started.

## Where things are

```
src/app/            pages, and the API under api/
src/features/       one folder per part of the interface: auth, dashboard, editor, files, review, sharing, versions
src/components/ui/  buttons, dialogs, menus and other shared controls
src/server/         sign-in, permissions, saving, live updates, review, versions, files
src/shared/         used by both sides: roles, request formats, the editor's text format
drizzle/            database migrations
tests/  e2e/        automated tests
```

## More

- [ARCHITECTURE.md](ARCHITECTURE.md): what was prioritized and why, how saving and live editing work, permissions, data model
- [AI_WORKFLOW.md](AI_WORKFLOW.md): how AI was used and checked
- [SUBMISSION.md](SUBMISSION.md): what is included, what is partial, what comes next
- [PLAN.md](PLAN.md) and [IMPLEMENTATION_CHECKLIST.md](IMPLEMENTATION_CHECKLIST.md): the scope, and the proof for each item
