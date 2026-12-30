---
name: ai-checks
description: The contradiction check starts by itself after decisions, the wording check only by hand; a result belongs to one version of the decisions
keywords: [consistency, nuoseklumas, prieštaravimai, conflicts, wording drift, formuluotės, version, cache, export, warning]
source: repository owner, spec "wizard flow redesign"
updated: 2026-12-30
---

### Rule / Fact
- The contradiction check (`consistency`) starts by itself 30 seconds after the last answer, or at once when the questions end, inside the budget. "Kiti veiksmai" and the export step also start it.
- It does not start while a contradiction is open, because the next answer changes the decisions again.
- The wording check (`wording-drift`) starts only by hand. It reports wording differences, never contradictions. `pre-check` also starts only by hand.
- Each check stores its result and `decisionSetVersion` in `jobLog.resultJson`. The same version returns the stored result without a model, also with another model or device.
- Two different results for one version are a model error in the job log, not new contradictions.
- `consistencyStateOf` tells `unchecked`, `outdated` or `fresh` from the version. A new description alone does not make a check outdated.

### Why
- An equal input that is checked again only gives noise, and paid noise.
- A check after each single answer would cost more than one check of several answers.

### How to apply
- A test that needs a second model call must first change a decision.
- Export warnings never block a copy or a download.

Related: [[settled-contradictions]], [[automation-budget]], [[stack-decisions]], [[ai-access]]
