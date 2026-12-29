# How AI was used

## Tools

**Claude Code** (Anthropic's coding agent, running Claude Opus 5.6) inside VS Code. It wrote the code, the tests and the first version of these documents, ran the checks, and used a Chrome connection to set up the repository and hosting. The product itself contains no AI feature.

My part was the direction: the written instructions, the review of the plan, the limits, the design brief, the approvals and the account sign-ins.

## How the work was run

1. **Instructions before code.** I gave the agent a written brief with the required features, the security rules and what counts as done. Three rules shaped the result most:
   - "A UI control does not count as a completed feature unless its backend logic, persistence and user interaction work."
   - "Do not claim the product is deployed until you have opened and tested the actual public URL."
   - "Do not claim genuine real-time collaboration if the implementation only uses polling or simulated UI indicators."
2. **Plan first, then a review.** No code was written until I had approved a plan with an order of work, clock limits and a list of what to cut first. The first plan was sent back.
3. **Features fast, then tests that try to break them.** The first version of all features came in one pass. The tests followed, and most of the time went into what they found. Each fix is its own commit.
4. **A separate design pass.** Once the functions worked, I sent a design brief, and the interface was rebuilt on top of the same logic.

## Where it saved the most time

- **First working version of every feature in about 35 minutes** (19:55 to 20:28), including the database, permissions, import, export and live editing.
- **Reading library source code.** The exact behavior of TipTap, Yjs and Better Auth was looked up in the installed packages instead of guessed.
- **Tests.** 181 automated tests in one session. By hand, the permission tests alone (every role against every route) would have been cut short.
- **Finding rare inputs.** The Markdown import was run on 400 real README files, which nobody would do by hand.

## What was changed or rejected

| AI output | What happened |
|---|---|
| First plan: live editing over Postgres `LISTEN/NOTIFY` with an in-memory hub | Sent back. It would have failed between server copies and on the free database's pooled connections. Replaced by a stored edit log. |
| First plan: own sign-in code | Sent back. Replaced by a maintained library. |
| First plan: saving the whole document each time | Sent back. Replaced by small, numbered edits that can't overwrite each other. |
| Hosting options that ask for a payment card | Ruled out by my zero-cost rule. |
| First interface | Worked, but looked like a plain tool. I asked for a professional redesign and gave a detailed brief. |
| Redesigned interface | I tried the live site and sent it back with screenshots: the browser's own dropdown list, a people search that found almost nobody, one endless page, no page controls in the list. Now there are A4 pages, a matching dropdown, suggestions while typing, and numbered pages. |
| Editor that crashed on its first render, and an API error on routes without parameters | Both appeared only in the production build. Found by the browser tests and fixed. |
| Two people starting in the same empty paragraph got repeated letters | Found by a two-browser test. The cause was in how empty paragraphs are created; fixed there, and the new test was shown to fail without the fix. |
| Markdown import through the editor library's own reader | 78 of the 400 README files failed and tables vanished without a message. Replaced; now all 400 import. |
| Two browser tests that failed although the app was right | The tests were corrected to wait for the right moment. The checks themselves were not loosened. |
| Sign-in page on phones | All tests passed, but a screenshot showed the cards running off the screen. Fixed after looking at the screens at three sizes. |
| Editor code that was downloaded only after a click on a document | I noticed on the live site that documents opened slowly. Timing each step showed 9 seconds for the first one, nearly all of it that download. The code is now fetched while the list is on screen, and the document itself when the mouse rests on it. On the same connection the first document then opened in 1.4 seconds. |
| Sign-in that reloaded the page, and toolbars that took the keyboard for a moment | Fine on my computer. On the public site a quick click or key press was lost. Found by running the same browser tests there. Both were fixed in the app, not in the tests. |

## How it was verified

- **Correctness:** 158 unit and integration tests call the real API handlers against Postgres. They cover every role and action, strangers on every route, simultaneous saves, hostile files and lost connections.
- **Reliability:** 23 browser tests on the production build, with two copies of the app on one database. One test stops the server while someone is typing.
- **On the public site:** the same browser tests also ran against the live app, except the one that stops a server. They showed two problems that never appeared on my computer: a click that was lost right after signing in, and an early download that held up other requests on a slow connection. Both were fixed. The last full run there was before the second fix; after it, the full set passed on the production build on my computer.
- **Experience:** screenshots of the main screens at 1440, 820 and 390 pixels, a test that uses every formatting control, and automated accessibility scans of the main screens and dialogs.

## What I take from it

The agent was fastest at producing a complete first version, and weakest at noticing what it hadn't tried: production-only errors, two people at once, odd files, small screens, slow connections. The time saved on writing went into checks that force those situations.
