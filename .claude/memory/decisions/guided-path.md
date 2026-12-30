---
name: guided-path
description: An idea is a wizard with one step, one recommended choice and one main button; machinery is only in the advanced settings
keywords: [ui, layout, wizard, step, choice cards, primary button, progress, resume, postponed, settings, advanced, board, mobile]
source: repository owner, spec "wizard flow redesign"
updated: 2026-12-30
---

### Rule / Fact
- `nextStepOf` (`src/features/wizard/wizard-step.ts`) finds the one next step from the rows alone. The board label, the wizard and the automation all use the same `factsOf`. Do not decide a next step anywhere else.
- Questions, contradictions and technologies use `ChoiceCards`: a real radio group with the recommendation preselected and own words as the last choice. The decision keeps a mark when the recommendation was accepted unchanged.
- Discussion and history lead to the same choice cards. There is one way to change a decision.
- The app moves the status itself (`settle.ts`, `idea-store.ts`) and shows a notice with an undo. The status menu is only an override. `Įgyvendinama` and `Baigta` exclude each other.
- Progress names an exact total only when the search for questions is closed. Before that it shows the usual range from three or more finished ideas, or only the number.
- The step of each idea is stored on the device (`wizardStepPrefix`), not synced.
- Tier, model, exact price, job log, glossary tools and debug log are only in "Išplėstiniai".

### Why
- The owner saw an answered idea that stayed in Klausimai, warnings without an action, and the next action hidden in a menu.
- A precise total that grows destroys trust.

### How to apply
- A warning needs its fix button beside it.
- A new step needs an entry in `STAGES`, `next-label.ts`, `wizard-path.ts` and `clipping-audit.ts`.
- An idea that is already being built never goes back to a missing first description or analysis (`needsDescription`, `needsAnalysis`).
- `bun run e2e:wizard`, `e2e:daily` and `e2e:clipping` prove these rules.

Related: [[automation-budget]], [[binding-cost-label]], [[interface-gotchas]], [[status-translation]]
