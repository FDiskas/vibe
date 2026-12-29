---
name: interface-gotchas
description: Causes of a cut-looking Į, a cut select list, and notices that cover or close a dialog
keywords: [font, noto sans, segoe ui, ogonek, į, sonner, toast, notice, dialog, select, popper, radix, tooltip, link]
updated: 2026-12-29
---

### Rule / Fact
- The app uses Noto Sans. In Segoe UI the hook of "Į" is about 1 px wide at 14 px, so the letter looks cut although no box cuts it.
- Sonner sets its own font family, so the toaster needs `font-sans!`.
- A Radix modal turns off pointer events on `body` and closes on a press outside. The toaster needs `pointer-events-auto`, and `DialogContent` ignores presses inside it.
- `--notice-space` in `globals.css` makes dialogs shorter while a notice shows.
- The Radix select position `item-aligned` puts items above the visible area near the top of the screen. `select.tsx` uses `popper`.

### Why
A changed line height or overflow does not fix the letter. The cause was found by a comparison of enlarged glyphs of several fonts.

### How to apply
- Show notices only through `src/lib/notify.ts`, not with `toast` directly.
- A new dialog with its own height must subtract `--notice-space`.
- Give the reason of a disabled button with `ActionButton`.
- `Link` must call a passed `onClick`, because a Radix trigger with `asChild` passes one.
- `bun run e2e:interface` checks these points.

Related: [[browser-checks]]
