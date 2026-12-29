---
name: ai-access
description: How the app uses AI subscriptions and API keys, and which options were rejected
keywords: [claude, codex, gemini, antigravity, agy, subscription, oauth, openrouter, api key, tanstack, ai-react, terms]
source: repository owner asked for both access types, because a subscription uses fewer credits
updated: 2026-12-29
---

### Rule / Fact
- Subscriptions: the server runs the official, unmodified `claude`, `codex` and `agy` (Gemini) programs. The owner signs in once in the container terminal. The app never reads their tokens.
- Subscriptions work only when `APP_ACCESS_TOKEN` is set.
- API access: `@tanstack/ai` with its provider adapters, on the server only.

### Why
- A subscription belongs to one person, so an open server must not offer it to visitors.
- Anthropic does not let third-party apps offer Claude login or handle its tokens. No rule was found that clearly allows a wrapper for one owner, so the README tells the user to check the terms.
- Gemini uses `agy` (Antigravity), because Gemini CLI does not accept Google AI Pro or Ultra accounts since June 2026. Google's terms allow `agy` in headless mode, but not as a "raw model proxy" and not for several users: https://antigravity.google/terms
- Rejected, "Sign in with ChatGPT" in `@tanstack/ai-openai`: it needs a localhost callback, so it cannot work on a hosted server.
- Rejected, `@tanstack/ai-react`: its hooks keep the answer in a mounted component. Answers here must be saved, synced and visible on other devices.

### How to apply
- Do not build a login page for Claude or ChatGPT accounts in the app.
- Do not pass API key variables to the programs. With a key, they bill credits instead of the subscription.
- `agy` accepts a fake server for tests: `GOOGLE_GEMINI_BASE_URL` and `GEMINI_API_KEY`, with `"modelProvider": "gemini"` in its `settings.json`. Trust its real output more than its docs.
- `agy` saves every conversation. `clients/antigravity.ts` deletes it after each answer, also the `brain/<id>` folder that `agy conversations clean` leaves.
- Real subscription answers and the OpenRouter sign-in are not covered by tests. Check them by hand after a change in `src/server/ai`.

Related: [[stack-decisions]]
