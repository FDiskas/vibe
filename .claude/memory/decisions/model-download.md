---
name: model-download
description: Where a model download shows, how it resumes, and why it uses parts, locks and notes
keywords: [download, progress, chip, card, resume, range, parts, queue, lock, retry, cancel, partial, layout shift]
source: repository owner, spec "fix the local model download UI", 2026-12
updated: 2026-12-30
---

### Rule / Fact
- The only progress bar of a download is in its model card (`model-files.tsx`). Elsewhere `download-chip.tsx` shows the percent. The chip hides while the card is mounted, and it never goes in a dialog.
- A download never moves the page and never shows a notice. A screen reader hears the start and the end from `download-announcer.tsx`.
- Cancel keeps the stored bytes, and the card tells their size with "Tęsti" and "Ištrinti".
- A file above 16 MB is stored as parts (`file-parts.ts`) under its address with `?vibe-part=N`. It is never joined into one file. Files of earlier versions stay in one piece, and both forms are read.
- Web Locks allow one download for all tabs of a browser (`download-lock.ts`).
- After a failed download the app returns to an installed model. The note in `download-notes.ts` keeps that name, so a later success makes the wanted model active again.

### Why
- A notice makes dialogs shorter through `--notice-space`, so it would move the page.
- The largest model files have about 2 GB. The Cache API stores only complete responses, so without parts an interruption loses the whole file. Joining the parts would need the double space.
- No warning before the tab closes: at most one part is lost.

### How to apply
- WebLLM reads its own caches, so its files are not split. It resumes after whole shards.
- Count bytes from the network apart from stored bytes. Otherwise a resume shows a false speed.
- `bun run e2e:download` checks places and pixels, and `bun run e2e:network` checks interruptions. Both use a fake worker. After a change in `file-parts.ts`, also run a real download of the small sentence model.

Related: [[local-models]], [[guided-path]], [[interface-gotchas]]
