# Plan

The plan this project was built from, and what changed on the way.

## The slice

A small team writes a document together: one person starts it, shares it, others edit or comment, and nobody is afraid of losing something. Four demo people stand for the four roles.

**Must work:** create, rename, edit, format, save and reopen; import a file; share with an owner and at least one other role; formatting and access that survive a reload; a public site; tests; honest notes.

**Added, in this order:** export, comments, live editing, version history, suggestions. Live editing came before restoring versions and accepting suggestions, because both change text on the server and have to reach open editors.

**Left out on purpose:** tables, pictures, email invitations, password reset, workspaces, import into an existing document, editing offline after closing the page. Each is common in document editors, and none is needed to show the slice above.

## Order of work

| Phase | Work |
|---|---|
| 1. Foundation | Project, database, sign-in, demo people, permission table, first deployment |
| 2. Core | Documents page, editor, saving, reopening |
| 3. Sharing | Roles, share dialog, refusal tests |
| 4. Files and review | Import, export, comments |
| 5. Together | Live text, people, cursors, reconnecting, versions, suggestions |
| 6. Quality | Full test run, design, accessibility, phone, documents, checks on the public site |

Saving used its final format from phase 2, so live editing was an addition and not a rewrite.

## Rules for cutting

If time ran short, features would go in this order: suggestions, other people's cursors, grid view, editing comments. Mandatory features, permission tests, deployment and documentation could not be cut. In the end none of the four had to go.

## When something counts as done

- **Complete:** the interface, the server's logic, the stored data and the permission check all work, shown by a passing test or a check on the public site.
- **Partial:** works, with a named gap in [SUBMISSION.md](SUBMISSION.md).
- **Not built:** no button for it exists in the app.

Sharing counts only if the server refuses the wrong role. Live editing counts only if two browsers end with the same text on the public site. History counts only if a version can be opened and restored.

## What changed on the way

| Change | Reason |
|---|---|
| Live editing reads a stored edit log instead of using `LISTEN/NOTIFY` and memory | The first design would have failed between server copies and on a free database |
| A sign-in library instead of own code | Less risk for the same effort |
| Suggestions and comments stay readable while others type, because they are attached to characters | Positions would have moved |
| Markdown import was rewritten | A test with 400 real files showed that a fifth of them failed |
| A full design pass after the features worked | The first interface did its job but didn't look like a product |
| Sorting was added to the documents page | Part of the design brief |
| A4 pages, numbered list pages and suggestions while typing were added | Found missing when I tried the live site |
