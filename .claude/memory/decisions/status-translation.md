---
name: status-translation
description: Old idea statuses are translated on each read, never rewritten in bulk
keywords: [status, migration, analyzing, implementing, cancelled, archive, reversible, idea-status, evolu_history]
source: repository owner, spec "7 columns become 4"
updated: 2026-12-29
---

### Rule / Fact
- `fromStoredIdea` in `src/db/idea-status.ts` turns `analyzing`, `implementing` and `cancelled` into a status with the marks `isArchived` and `isImplementing`. `toRows("idea")` calls it for every row.
- The database keeps the old value until the user changes the state of the idea. `saveIdeaState` then writes the status, the position and both marks together.
- `toLegacyStatus` is the way back.
- An old cancelled idea has no last status. Its restore reads `evolu_history`, and without a history the content decides.

### Why
Evolu keeps the newest write of each column. A bulk write at start could replace a newer change from a device that has not synced yet.

### How to apply
- Read ideas through `toRows`. A raw query on `idea.status` still meets old values.
- Do not remove old statuses from `STORED_IDEA_STATUSES`: databases, old backups and other devices hold them.
- Never write the status alone, or an old value and a new mark mix.
- `tests/idea-status.test.ts` and `bun run e2e:migration` cover all seven old statuses.

Related: [[guided-path]], [[evolu-gotchas]]
