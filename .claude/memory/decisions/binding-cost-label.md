---
name: binding-cost-label
description: A job keeps the tier, model and price of its button; only a confirmed click or an allowed budget spends money
keywords: [cost, price, tier, escalation, local, lokalus, free, automation, trigger, budget, repair, followUp]
source: repository owner
updated: 2026-12-30
---

### Rule / Fact
- One click is one request with the tier and model on the button. `runAiTask` never changes the tier and never pays for a second attempt. Only a `:free` provider model repeats a bad answer once.
- A failed job saves `followUp` in `jobLog.routeJson`. The retry or escalation is a new job with that value as `repair`. An escalation always goes through `confirmPaid`.
- Local jobs may start on events (`src/features/automation`). Paid ones need the `paidAutomation` setting, a monthly budget and a known price.
- A card and an idea header show one number, with "+ nežinoma" when a price is unknown. The split by job kind is only in Stats.
- The price on a button can be a range when the providers of an OpenRouter model differ. Budget checks use the highest price.
- A menu action has its tier in the submenu "Pakopa vienam kartui". The choice ends when the menu closes.

### Why
The owner saw a "0 €" button that could spend money through a fallback, and totals that showed only "?".
Rejected: a warning under the button, because the label itself must be the promise.

### How to apply
- Do not add a fallback to another tier inside a job. Offer it in `FollowUpActions`.
- `:free` models get no web search, because OpenRouter charges for search separately.
- A refused request costs 0 €. Keep it out of estimates (`REJECTED`), or a paid model shows "0 €".
- Stores only `announce` what happened. They do not know which jobs follow.
- `bun run e2e:cost` and `bun run e2e:automation` prove these rules.

Related: [[manual-ai-checks]], [[ai-access]], [[openrouter-prices]]
