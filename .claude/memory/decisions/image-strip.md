---
name: image-strip
description: How picked, pasted and dropped images reach a strip, and what a new place that takes images must use
keywords: [attachment, image, thumbnail, tray, staged, stored, duplicate, hash, undo, focus, lightbox, paste, drop, webp]
source: repository owner, spec "attachment previews with per-image removal"
updated: 2026-12-30
---

### Rule / Fact
- `image-tray.ts` holds picked files for every place. `useStagedImages` keeps them until an idea or a comment exists. `useStoredImages` stores each one at once.
- A tray image stays visible until its database row shows, then `release` drops it.
- `originalSha256` and `originalByteSize` are set only when a reduced copy is stored. Older rows have null, and nothing rewrites them.
- Two images are equal when any of their hashes match, inside one owner. The same image can be on an idea and on a comment.
- Pasted HTML wins over a file only when it contains text. "Copy image" in a browser gives HTML with only an `<img>`.
- The model never gets the stored file. `ai-images.ts` sends at most `MAX_AI_IMAGES` description images, each reduced to `AI_IMAGE_MAX_DIMENSION`.

### Why
Without the hash of the original, a large file that is picked again and stored in the other size becomes a silent copy. An undo after a sent draft would put the image into the next draft, so `clear` also hides the undo notice.

### How to apply
- Do not filter files by type before the tray. The tray must show the reason for a bad file.
- A button that adds images needs `ATTACH_BUTTON`. It takes the focus when the last image goes.
- Sent comments use `SentImages`, where only the lightbox removes an image.
- `bun run e2e:images` and `bun run e2e:stored-images` prove this.

Related: [[calm-layout]], [[evolu-gotchas]], [[interface-gotchas]]
