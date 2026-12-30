---
name: manual-ai-checks
description: The contradiction and wording checks start only by hand; a result belongs to one version of the decisions
keywords: [consistency, nuoseklumas, prieštaravimai, conflicts, wording drift, formuluotės, version, cache, manual, export, warning]
source: repository owner
updated: 2026-12-30
---

### Rule / Fact
- The contradiction check starts only from a user's click: "Tikrinti prieštaravimus" in "Daugiau veiksmų", the conflicts dialog or the export dialog, or "Sugeneruoti iš naujo" in the export dialog.
- The wording check ("Tikrinti aprašymo formuluotes", kind `wording-drift`) also starts only by hand. It reports wording differences, never contradictions.
- Each check stores its result and `decisionSetVersion` in `jobLog.resultJson`. The same version returns the stored result without a model, also with another model or device.
- Two different results for one version are a model error in the job log, not new contradictions.
- `consistencyStateOf` tells `unchecked`, `outdated` or `fresh` from the version. A new description alone does not make a check outdated.
- `descriptionStateOf` gives the one state of the description header.
- The local pre-check (`pre-check`) may start by itself after a decision. It only stores a hint.

### Why
- The owner asked for a manual start. The original spec describes an automatic check, so a reader of the spec alone would add it back.
- An equal input that is checked again only gives noise, and paid noise.

### How to apply
- Do not enqueue `consistency` or `wording-drift` from a store or an effect, and do not add them to `AUTOMATIC_KINDS`. `tests/e2e/flow.ts` checks this for `consistency`.
- A test that needs a second model call must first change a decision.
- Export warnings never block a copy or a download.

Related: [[settled-contradictions]], [[binding-cost-label]], [[stack-decisions]], [[ai-access]]
