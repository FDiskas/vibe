---
name: binding-cost-label
description: A paid button shows a rounded price and asks once; no hidden change of tier; model and exact price are only in the advanced settings
keywords: [cost, price, rounded, tier, escalation, local, lokalus, free, repair, followUp, confirm]
source: repository owner, spec "wizard flow redesign"
updated: 2026-12-30
---

### Rule / Fact
- One click is one request. `runAiTask` never changes the tier and never pays for a second attempt. Only a `:free` provider model repeats a bad answer once.
- On the normal surface a price is rounded (`rounded-price.ts`), without a model name. Tier, model and exact price are only in "Išplėstiniai": the internal jobs and the replay in the debug log (`confirmReplay`).
- A failed job saves `followUp` in `jobLog.routeJson`. The retry or escalation is a new job with that value as `repair`. An escalation always goes through `confirmPaid`.
- An unknown price is `null` and never 0. The settings show it with a fix; a card shows no cost.
- Budget checks use the highest price of a range.

### Why
The owner saw a "0 €" button that could spend money through a fallback, and later prices with five decimals and model names on every step.

### How to apply
- Do not add a fallback to another tier inside a job. Offer it in `FollowUpActions`.
- `:free` models get no web search, because OpenRouter charges for search separately.
- A refused request costs 0 €. Keep it out of estimates (`REJECTED`), or a paid model shows "0 €".
- Stores only `announce` what happened. They do not know which jobs follow.
- `bun run e2e:cost` proves these rules.

Related: [[automation-budget]], [[ai-checks]], [[ai-access]], [[openrouter-prices]]
