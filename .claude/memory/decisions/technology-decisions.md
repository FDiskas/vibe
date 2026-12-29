---
name: technology-decisions
description: How a technology goes from a proposal to an ADR decision and the export, and which guards are in code
keywords: [technology, technologijos, analysis, adr, recommendation, blocker, export, stack, variant]
source: repository owner
updated: 2026-12-29
---

### Rule / Fact
- A proposal lives in `technologyItem`. An accepted one becomes a normal `question` row with `technologyArea` and `adrReason`. After that the question holds the truth, and the item only shows it (`item-state.ts`).
- Code writes the section "Pasirinktos technologijos" from the accepted decisions, in the precise description and in the export (`technology-decisions.ts`). An export replaces an older copy of this section.
- `cleanTechnology` drops a recommendation for a named, decided or rejected choice. `cleanCorrection` drops a corrected text that uses a proposed technology.
- The analysis verifies or recommends in its one request. "Siūlyti kitą variantą" is its own job kind, `technology`.
- The analysis is the action "Patikrinti prieš eksportą" in Paruošta. A blocker and a new question arrive with the question status `suggested`. Only an accepted one opens and moves the idea to Klausimai. A rejected one becomes `cancelled`, so the model does not suggest it again.

### Why
- The owner requires that no unaccepted proposal reaches the export. A rule in a prompt is not enough for that.
- One click is one request ([[binding-cost-label]]), so the analysis cannot start a second job for technologies.
- A technology decision does not mark the corrected text as stale, because the code keeps that section current. Otherwise accepting an item would discard a correction from the same analysis.

### How to apply
- Do not use the heading "Pasirinktos technologijos" for other content. The app removes and rewrites that section.
- The export note uses `namedTechnologies` of the last report, so a technology that only the description names counts only after an analysis.
- Keep the answer limit of `analysis` below `LOCAL_CONTEXT_TOKENS`, or the tier "Lokalus" becomes unavailable for it.
- `bun run e2e:technology` proves these rules without Docker.

Related: [[manual-ai-checks]], [[token-limits]], [[binding-cost-label]]
