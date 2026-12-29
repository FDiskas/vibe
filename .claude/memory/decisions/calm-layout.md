---
name: calm-layout
description: What the daily screen may show, and where every other function goes
keywords: [ui, layout, clutter, disclosure, primary button, menu, fold, settings, advanced, badge, card, mobile]
source: repository owner, spec "simplify the visible product, keep the machinery"
updated: 2026-12-29
---

### Rule / Fact
- The idea window shows the description, the current question or the precise description, the decisions, and one main button. `primary-action.ts` picks that button from the status and the questions.
- Every other action is in "Daugiau veiksmų" (`more-actions.tsx`). Every other content is a closed fold (`idea-folds.tsx`).
- A fold opens by itself only when it holds something new: an analysis report without a review, or a discussion in Idėja.
- No contradictions, no UI. Otherwise a count in the header and a mark on each affected decision open one dialog.
- A badge opens its explanation or its detail on click (`explained-badge.tsx`).
- Settings have a basic level that fits 1280×800 without a scroll. The rest is behind "Išplėstiniai", which each device remembers. Downloaded models stay in the basic level, because they use gigabytes.
- A phone shows one column at a time.

### Why
The owner found the screens overcrowded and did not want to lose a function. Hidden content therefore always has a visible, named opener.

### How to apply
- Before you add a control to a screen, look for a place in the menu, a fold or the advanced settings.
- Never hide an error, a running job, or the tier, model and price of a paid button.
- A new fold needs a name in `fold-section.tsx`, and `FOLD_COUNT` in `clipping-audit.ts` must follow.
- `bun run e2e:daily` proves these rules, with contrast, keyboard, 44 px targets and alignment.

Related: [[binding-cost-label]], [[interface-gotchas]], [[status-translation]]
