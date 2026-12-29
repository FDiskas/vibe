---
name: openrouter-prices
description: OpenRouter catalog, price snapshots, real charges in USD, ECB rate; what stays in recorded euros
keywords: [openrouter, catalog, price, snapshot, usd, eur, ecb, rate, estimate, range, endpoints, usage]
source: repository owner (spec "automatic OpenRouter model catalog and pricing")
updated: 2026-12-30
---

### Rule / Fact
- `Call.usd` is the truth. `Call.cost` holds euros at the rate of that day, for older app versions. The screen shows `usd` times the current rate.
- A call without `usd` (an older log, or a price entered in euros) keeps its recorded euros. Never rewrite old job logs.
- `priceSnapshot` only gets new rows. The row id comes from model, day and quote, so two devices do not make duplicates.
- For OpenRouter an error answer costs 0. Only a request without any answer stays unknown, because OpenRouter can still charge it.
- The estimate uses the output cap of the job, so it is an upper limit. Other providers use the average of recent calls.

### Why
Prices kept by hand become old, and a fixed rate of 0.90 was wrong. The reported charge is the only exact number.
Rejected: `flex` and `priority` offers in the range, because a request must ask for them. Rejected: `pricing.overrides` (long prompts, hours), because the estimate cannot know them.

### How to apply
- The catalog and the offers are in the Cache API as `openrouter-catalog-v1`. Do not start the name with `vibe-`: the service worker deletes those caches.
- Routers such as `openrouter/auto` have the price "-1", which means variable. `:batch` models have no chat endpoint, so the picker leaves them out.
- `per_request_limits` is null for all models today. The picker shows it when it has a value.
- `bun run e2e:openrouter` proves the catalog, the charge, the rate and the offline rules.

Related: [[binding-cost-label]], [[token-limits]], [[browser-checks]]
