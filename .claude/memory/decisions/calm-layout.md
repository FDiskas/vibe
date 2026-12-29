---
name: calm-layout
description: How screens stay uncluttered without losing a function
keywords: [ui, layout, crowded, clutter, sidebar, section, disclosure, settings, split button, card]
source: owner request to make all screens less crowded and keep every function
updated: 2026-12-29
---

### Rule / Fact
- The idea window shows one section at a time. `section-nav.tsx` lists the sections: a sidebar from `md`, one dropdown on a phone. The status picks the first section (`firstSection`).
- One question is expanded at a time. The next open one follows an answer (`expandedQuestionId`).
- An AI action is one split button (`Generate`): the label with tier, model and price, and an arrow with the tier for one run (`tier-menu.tsx`).
- Rare content is closed: `Disclosure` inside a block, `CollapsibleBlock` for a whole settings block. Its summary line says what is inside.
- A board card shows a cost only when there is one.

### Why
The owner found the screens overcrowded and did not want to lose a function. Hidden content therefore always has a visible, named opener.

### How to apply
- Before you add a control to a screen, look for a section or a closed block where it belongs.
- Never hide the tier, model or price of an AI button, an error, or an open job.
- A new section goes into `idea-sections.ts`, and `SECTION_COUNT` in `clipping-audit.ts` must follow.

Related: [[binding-cost-label]], [[interface-gotchas]]
