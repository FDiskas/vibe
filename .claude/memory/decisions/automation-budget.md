---
name: automation-budget
description: Automation runs by default inside a monthly cap; which jobs start by themselves and what blocks them
keywords: [automation, budget, level, cap, pipeline, trigger, settle, free, unknown price, pause, notice]
source: repository owner, spec "wizard flow redesign"
updated: 2026-12-30
---

### Rule / Fact
- Until the user chooses, the level is `standard` with a cap of 5 EUR a month (`level.ts`). The board shows the cap. The budget question appears once, after the first idea.
- A user who earlier switched `paidAutomation` off keeps a cap of 0: only free work starts.
- `pipelineJobs` decides from the state of the idea, not from the last event. `settledKey` and `wasTried` stop a second run after an undo, a failure or a stop.
- `planAutomaticJob` refuses a job with an unknown price, or when spent + reserved + estimate passes the cap.
- An explicit local tier never becomes a paid request. Topics, embeddings and image notes start by themselves only on the device.
- Image notes (`image-description`) start on `images-changed`. `needsImageNotes` stops a run when the device has the notes already. Only this event renews them, and it renews nothing else (`isOutdatedBy`).
- The analysis starts by itself only on the level `full`.

### Why
The owner asked for a pipeline that runs itself, but no paid job without a shown price or a budget.

### How to apply
- A new automatic job needs an entry in `AUTOMATIC_KINDS` and, if the state starts it, a rule in `pipeline.ts`.
- In a test, a model with an unknown price blocks automation, and `FREE_MODEL` lets it run. A test that counts requests of a priced model sets the level "Išjungta".
- `bun run e2e:automation` and `e2e:budget` prove these rules.

Related: [[guided-path]], [[binding-cost-label]], [[ai-checks]]
