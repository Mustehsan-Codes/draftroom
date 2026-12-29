# Architecture

## What was prioritized, and why

1. **Never lose or mix up text.** An editor that loses a paragraph once isn't used again. Saving came first, and it was built in the form that live editing needs, so adding a second person didn't mean rewriting it.
2. **Access decided by the server.** Sharing is only real if the wrong person is refused. One table of roles and actions drives the API, the interface and the tests.
3. **A coherent path over a long feature list.** Create, write, share, review and restore work end to end. Tables, images, email invitations and workspaces were left out on purpose.
4. **Zero running cost.** Everything had to run on free plans without a payment card. That ruled out a separate WebSocket server and Redis, and shaped how live editing works.

## How it fits together

One Next.js app and one Postgres database. The host may run several copies of the app at once, and Postgres is the only thing they share, so nothing depends on which copy a browser reaches.

```mermaid
flowchart LR
  A["Browser<br/>TipTap editor + Yjs text"] -- "edits, comments, sharing" --> R["API route<br/>sign-in, origin, input checks"]
  R --> P["Permissions<br/>role + action"]
  P --> S["Services"]
  S --> D[("Postgres")]
  A -- "opens a stream" --> L["Live stream"]
  L -- "checks for news every 0.4 s" --> D
  L -- "pushes edits, people, changes" --> A
```

- **`src/server/http/route.ts`** wraps every API route: who is calling, does the request come from our own pages, is the input valid, and one shape for errors.
- **`src/server/documents/store.ts`** loads and saves text.
- **`src/features/editor/document-session.ts`** is the browser's side of saving and live editing. It is a plain class, so its rules (order, retry, reconnect) are tested without a browser.

## Saving

The text is a [Yjs](https://github.com/yjs/yjs) document, a format made for merging edits from several people.

- An edit is **added to a log**, never written over the old text. Saving locks the document's row for a moment, takes the next number and inserts the edit. Two people saving at once can't overwrite each other.
- Every 50 edits the log is folded into a snapshot. The last 200 edits stay, so a browser that was away can ask for what it missed.
- "Saved" appears only after Postgres has confirmed. If a save fails, the edit stays in the page and is sent again, with growing pauses. Sending the same edit twice does no harm.

## Live editing

Each open document holds one stream from the server. The server checks the log for that document every 0.4 seconds and pushes anything new. So the browser receives pushes, but behind them is a short-interval check, not a broadcast between servers.

**Measured on the public site:** over 30 edits, the median delay from one screen to another was 0.9 seconds, 90% arrived within 1.3 seconds, and the slowest took 2.3. This was from Asia to a server on the US East Coast, so the distance is included. `npm run measure:live` repeats it.

- A browser that reconnects names the last edit it received, and gets everything after it.
- The role is read again at every check. A viewer's editor locks, and a removed person's page closes, while the document is open.
- Comments and suggestions are attached to characters, not to positions, so they stay with their words while others type.

**Opening a document** needs the editor's code, the largest download of the app, and the text. The code is fetched in the background as soon as the documents list is on screen, and the text when the mouse rests on a title. If somebody edits in between, the live stream adds what is missing.

## Pages

The editor shows A4 sheets with one-inch margins, a gap and a number. Only the screen knows about pages; they are not part of the document, so nothing about them is saved or sent to other people.

Empty floating blocks stand in front of the text, one for each margin and gap. The browser never lets a line overlap such a block, so it moves lines to the next page by itself, also in the middle of a paragraph. The code only counts how many pages the text needs ([`src/features/editor/pages.tsx`](src/features/editor/pages.tsx)). The PDF has the same page, margins and text sizes, but another program breaks its lines, so a page there may end a line or two earlier or later. On phones, where A4 would be too small to read, the text fills the screen instead.

## Permissions

| | Owner | Editor | Commenter | Viewer |
|---|---|---|---|---|
| Read, export, make a copy | ✓ | ✓ | ✓ | ✓ |
| Comment, reply, suggest | ✓ | ✓ | ✓ | |
| Edit text | ✓ | ✓ | | |
| Accept suggestions, resolve any comment | ✓ | ✓ | | |
| See history, save a version | ✓ | ✓ | | |
| Rename, restore a version, manage access, delete | ✓ | | | |

People can always resolve their own comments, withdraw their own suggestions and leave a document shared with them. Someone without access gets "not found", which doesn't reveal that the document exists. The table lives in [`src/shared/policy.ts`](src/shared/policy.ts).

**Other safeguards:** passwords hashed with scrypt; sessions stored in the database, so signing out ends them at once; limits on sign-in attempts and imports; requests from other sites refused; imported files checked by name, content and size, with scripts and unsafe links removed; people can be found by name, but their email addresses stay partly hidden, also after sharing with them, because anyone can register on the public site.

## Data

```mermaid
erDiagram
  user ||--o{ documents : owns
  user ||--o{ document_shares : "is given access"
  documents ||--o{ document_shares : "shared through"
  documents ||--o{ document_updates : "edit log"
  documents ||--o{ document_versions : history
  documents ||--o{ comments : has
  comments ||--o{ comment_replies : has
  documents ||--o{ suggestions : has
  documents ||--o{ presence : "open tabs"
  documents ||--o{ attachments : "imported from"
  documents {
    uuid id PK
    text owner_id FK
    text title
    bytea snapshot "text up to snapshot_seq"
    int snapshot_seq
    int seq "number of the last edit"
    text plain_text "for search and previews"
    timestamp deleted_at "set while in Trash"
  }
  document_updates {
    uuid document_id PK
    int seq PK
    text author_id FK
    bytea data
  }
  document_shares {
    uuid document_id PK
    text user_id PK
    enum role "editor, commenter, viewer"
  }
  document_versions {
    uuid document_id FK
    int number
    enum kind "auto, manual, restored, imported"
    json content
  }
```

"Owner" is not a role that can be shared, so a document can't end up with two. Accounts and sessions are managed by the Better Auth library in its own tables.

## Main decisions

| Decision | Instead of | Reason |
|---|---|---|
| Edits in a Postgres log, checked by each stream | WebSocket server, Redis, or Postgres `LISTEN/NOTIFY` | The first two need another service, and we found no free one that asks for no card. `LISTEN` doesn't work through Neon's pooled connections. The cost is a slightly longer delay. |
| Yjs for the text | Saving the whole document, last write wins | People can type in the same sentence without losing letters. |
| Better Auth library | Own sign-in code | Password and session handling is the wrong place to be original. |
| Versions saved as readable JSON | Rebuilding them from the log | Old versions keep working even if the log format changes. |
| Imported originals kept in Postgres | File storage service | The host's disk is temporary, and files are at most 4 MB. |
| Numbered pages in the documents list | "Show more" | People can see how many there are, jump, and come back to the same page: search, order and page are in the address. |
| Suggestions replace text within one paragraph | Full tracked changes | Covers the common case, "say it like this", at a fraction of the size. |

## Limits

- Built for a handful of people per document. Each open tab costs two small queries every 0.4 seconds. For large groups, the next step is a WebSocket server that reads and writes the same log.
- Edits made offline are kept while the page stays open, not after closing it.
- Anyone with an account can be found by name. A company would limit this to its own people.
- There is no password reset or email confirmation, because no email service is connected.
- On the free plans, the first visit after a quiet period takes a moment longer while the database wakes up.
