---
name: settled-contradictions
description: What the contradiction check reads, how a pair stays settled under new wording, and which rules must stay strict
keywords: [consistency, conflict, identity, claim, fingerprint, dismissed, resolved, meta, mismatched, resolution, decision set, version, loop, prieštaravimai]
source: repository owner, spec "contradiction check must converge"
updated: 2026-12-30
---

### Rule / Fact
- The check reads only `[Q1] decision` lines from `buildDecisionSet`. No description, question title, comment, glossary or summary goes in.
- `questionRole` (`meta-question.ts`) leaves out meta, mismatched and resolution questions. `question.decisionRole` stores only a user's confirmation or the resolution mark. The text of a question is never edited.
- The identity of a conflict is the pair of decisions plus the claim of both statements (`claim.ts`: word stems, negation, numbers). Quotes are first widened to the whole decision sentence.
- A dismissed pair is filtered by claim in any decision. A resolved pair is filtered only for the same two decisions, so the same claim in a third decision is still reported.
- Settled pairs go to the model in short form, and `applyFindings` filters them again. The job log counts them.
- A resolution replaces only the losing sentence in the decision, with history and undo.
- A finding with low confidence, or with a source that is not a decision, is "to verify". It is never an open contradiction.
- A bad part of an answer is dropped and logged (`clean`). Only an answer with nothing usable fails (`check`).

### Why
- The generated description was a source. Each regeneration reworded settled sentences, so exact quotes no longer matched and the same pairs came back.
- A resolution question holds both old statements, so it made new contradictions.
- A wrong "Meta" mark hides a real decision. Each title pattern therefore covers the whole title.

### How to apply
- Add a title pattern only with a product question that must not match, in `tests/meta-question.test.ts`.
- Read decisions through `resolvedQuestions` and conflicts through `openConflicts`, not with a filter on the status.
- Change the prompt or the filter rules: raise `CHECK_RULES` in `check-record.ts`, or old results stay valid.
- `bun run e2e:notes` replays the logged loop. Keep it green.
- The claim match is lexical. A paraphrase with other words can pass it; the short list in the prompt is the second guard.

Related: [[manual-ai-checks]], [[binding-cost-label]], [[token-limits]]
