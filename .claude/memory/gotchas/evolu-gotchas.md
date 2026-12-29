---
name: evolu-gotchas
description: Evolu behaviour that fails at run time although the types pass
keywords: [suspense, flicker, evolu, ownerId, Invalid DbChange, createdAt, undo, exportDatabase, history, delete, useQuery]
updated: 2026-12-29
---

### Rule / Fact
- `ownerId` is a reserved column name. Attachments use `attachedToId`.
- An update must not contain system columns such as `createdAt`. Evolu then rejects the change with "Invalid DbChange for table …" and the write does nothing.
- `evolu.exportDatabase()` contains the credentials.
- Deleted and changed values stay in the history, on the device and on the relay.
- `useQuery` suspends for each query that is not loaded yet, and the nearest `Suspense` hides everything inside it.
- Evolu drops a query without a subscriber after a change. The next component that uses it suspends again, so a small button in a menu can blank the whole dialog.

### Why
TypeScript accepts a whole row where a function asks for `Pick<Row, …>`, so passing a full row to a function that spreads it compiles and fails only in the browser. Unit tests did not catch this; the browser test did.

### How to apply
- Name the fields in store functions (`{ id, status, position }`). Do not spread a parameter that a caller can fill with a full row.
- Use `exportDatabase()` for its size only, never for a download.
- Do not tell the user that deleting a key or a file removes it for certain. A key must be revoked at the provider.
- Do not start a query per list item: a new item then blanks the whole dialog. Load the rows of all items with one query in the parent (`useIdeaQuestionComments`).
- Subscribe to a query in the parent when a part that comes and goes uses it, as `use-idea-rows.ts` does with `useCredentials()`.
- Put a `Suspense` around a part that loads its own rows when it opens. `watchDialog` in `tests/e2e/page-actions.ts` finds this flicker.

Related: [[browser-checks]], [[stack-decisions]]
