---
name: settled-contradictions
description: How the app stops a contradiction warning from coming back, and which rules must stay strict
keywords: [consistency, conflict, identity, dismissed, meta, cache, retry, loop, self-conflict, prieštaravimai]
source: repository owner
updated: 2026-12-29
---

### Rule / Fact
- The identity of a conflict is the unordered pair of stored sources and the unordered pair of quotes (`conflict-identity.ts`). It never uses the labels `Q1`, because they move when a decision is added.
- A dismissal is permanent for the idea. A changed decision does not remove it. Its new text makes a new identity.
- A meta question is recognised from its text at each read (`meta-question.ts`). Nothing is stored or edited. `resolvedQuestions` leaves it out, so every AI context does too.
- The key of a stored answer has the model and the texts, but not the hints: changed labels, reviewed pairs and corrections (`cacheContext`).
- A rejected local answer is stored too. The same text never goes to the same local model twice, and a correction gives one more attempt.
- A bad part of an answer is dropped and logged (`clean`). Only an answer with nothing usable fails (`check`).

### Why
- In the idea "Notes" the answer "no decisions have been made yet" went into each check and paired with another decision each time.
- Local models run with temperature 0, so an equal input gives an equal answer.
- A failed job of a paid model is money lost, so one bad part must not fail the whole answer.
- A wrong "Meta" mark hides a real decision without a warning. Each title pattern therefore covers the whole title.

### How to apply
- Add a title pattern only with a product question that must not match, in `tests/meta-question.test.ts`.
- Use `openConflicts` for a count or a list. A filter on the status alone brings back pairs with a meta question.
- Read decisions through `resolvedQuestions`, not with a filter on the status.

Related: [[manual-ai-checks]], [[binding-cost-label]], [[token-limits]]
