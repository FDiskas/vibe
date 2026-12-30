---
name: interface-gotchas
description: Causes of a cut-looking Į, a cut select list, and notices that cover or close a dialog
keywords: [keyboard, mobile, viewport, font, noto sans, segoe ui, ogonek, į, sonner, toast, notice, dialog, select, popper, radix, tooltip, link]
updated: 2026-12-30
---

### Rule / Fact
- The app uses Noto Sans. In Segoe UI the hook of "Į" is about 1 px wide at 14 px, so the letter looks cut although no box cuts it.
- The ink of "J" in Noto Sans starts about 2 px left of its text box. A container with `overflow: hidden`, `truncate` or `line-clamp` and no side padding cuts it. Use `-mx-1 px-1` on that container.
- Sonner sets its own font family, so the toaster needs `font-sans!`.
- A Radix modal turns off pointer events on `body` and closes on a press outside. The toaster needs `pointer-events-auto`, and `DialogContent` ignores presses inside it.
- `--notice-space` in `globals.css` makes dialogs shorter while a notice shows. A notice with a description is taller and has its own value. `e2e:budget` measures it.
- A notice shows at the bottom centre, above every open list. The status menu is at the right end of the idea header, so its list stays clear of the notice on a low screen.
- Chrome on Android lays the keyboard over the page, and `dvh` ignores it. `interactive-widget=resizes-content` in `index.html` shrinks the page instead, so a dialog can scroll. Safari on iOS does not support it.
- The variant `keyboard-open:` finds the idea window by `data-idea-content`, so keep that attribute. It applies while the person types in the idea window on a phone screen lower than 30rem.
- The Radix select position `item-aligned` puts items above the visible area near the top of the screen. `select.tsx` uses `popper`.

### Why
A changed line height or overflow does not fix the letter. The cause was found by a comparison of enlarged glyphs of several fonts.

### How to apply
- Show notices only through `src/lib/notify.ts`, not with `toast` directly.
- A new dialog with its own height must subtract `--notice-space`.
- A dialog that a person writes in takes `FULL_ON_PHONE` from `dialog.tsx`.
- A horizontal scroll container needs `relative`. Otherwise an absolute child, such as `sr-only` text, widens the whole page on a phone.
- Give the reason of a disabled button with `ActionButton`.
- `Link` must call a passed `onClick`, because a Radix trigger with `asChild` passes one.
- `bun run e2e:interface` checks these points, and `bun run e2e:clipping` looks for cut letters in every dialog and menu.

Related: [[browser-checks]]
