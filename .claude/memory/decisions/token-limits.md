---
name: token-limits
description: Every AI request has a thought budget and an output cap, one schema copy, compact context and honest usage
keywords: [token, thinking, reasoning, effort, budget, maxOutputTokens, schema, structured output, glossary, usage, promptTokenCount, thoughtSignature, benchmark]
source: repository owner, spec "cap thinking, remove duplicated schema, honest usage"
updated: 2026-12-30
---

### Rule / Fact
- `src/features/routing/job-limits.ts` holds both limits of each job kind. `providers/thinking.ts` maps the thought limit to the provider, and adds the same room to the output cap, because every provider counts thoughts as output.
- The schema goes out once. `schema-prompt.ts` writes it as text only when `usesStructuredOutput` is false. Structured output is off by default for custom endpoints and local models.
- OpenAI refuses a schema (HTTP 400) when one property is not in `required`. `toAnswerSchema` in `run-ai-task.ts` adds every property, so an optional field must be `nullish` or `nullable`, never only `optional`. `tests/job-requests.test.ts` checks each job kind.
- Lengths stand only in schema descriptions, from `answer-lengths.ts`. Do not add "be concise" to a prompt.
- Question, suggestion and discussion jobs get compact decisions and term names. Consistency and pre-check get whole text, because they quote it word for word.
- The AI only adds glossary terms. It does not see the definitions, so it must not change them.
- Usage without the input count is derived from the total (`inputDerived`). Usage that is not enough stays unknown and gives an unknown price, never 0.
- `strip-signatures.ts` runs in `ask-provider.ts`, before anything can store an answer.

### Why
A logged Gemini question call used 10,261 tokens, 6,985 of them thoughts, because the request had no limit.

### How to apply
- Gemini 3+, OpenAI and Claude 4.6+ take a level, not a number, so thoughts can pass the budget. Compare them in Stats ("Mąstymas / riba") with a real key. The benchmark simulates thoughts.
- A new job kind needs an entry in `JOB_LIMITS`. `tests/job-requests.test.ts` inspects the raw request of every kind.
- `bun -e` with a module that loads Evolu never ends. Use a test instead.

Related: [[ai-access]], [[binding-cost-label]]
