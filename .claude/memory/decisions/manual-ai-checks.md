---
name: manual-ai-checks
description: The consistency check starts only by hand; the app shows when the last check is out of date
keywords: [consistency, nuoseklumas, prieštaravimai, conflicts, automatic, manual, export, warning]
source: repository owner
updated: 2026-12-29
---

### Rule / Fact
- The consistency check starts only from a user's click: "Tikrinti prieštaravimus" in "Daugiau veiksmų", the conflicts dialog or the export dialog, or "Sugeneruoti iš naujo" in the export dialog.
- An answered question and an opened export dialog do not start it.
- The local pre-check (`pre-check`) may start by itself after a decision. It only stores a hint and never replaces the final check.
- `consistencyStateOf` tells `unchecked`, `outdated` or `fresh`. The conflicts dialog and the export warnings show it. A move to Paruošta asks only when open contradictions exist.

### Why
The owner asked for a manual start. The original spec describes an automatic check, so a reader of the spec alone would add it back.

### How to apply
- Do not enqueue a `consistency` job from a store or an effect, and do not add it to `AUTOMATIC_KINDS`. `tests/e2e/flow.ts` checks this.
- The manual job finds the decisions made after the last check by itself (`changedDecisionIds`), because it has no single changed question.
- Export warnings never block a copy or a download.

Related: [[settled-contradictions]], [[binding-cost-label]], [[stack-decisions]], [[ai-access]]
