---
name: ai-rejected-options
description: Why the app has no subscription sign-in, no AI on the server and no @tanstack/ai-react
keywords: [subscription, prenumerata, claude, chatgpt, siwc, codex, gemini, terms, oauth, ai-react, server, rejected]
source: repository owner, and the terms of the providers
updated: 2026-12-29
---

### Rule / Fact
Do not offer a subscription login of Claude, ChatGPT or Google, and do not run AI on the app server.

### Why
- Limits on subscriptions come from the providers. That the app is offline-first, or that the token stays with the user, does not change them:
  - Anthropic forbids other apps to offer or hold a Claude login: https://code.claude.com/docs/en/legal-and-compliance
  - Google forbids its login outside its own program: https://antigravity.google/terms. A pilot allows only listed apps: https://aistudio.google.com/docs/google-ai-plan-in-other-apps
  - OpenAI returns only to `127.0.0.1`, asks to keep tokens out of browser storage, and asks a hosted app to complete its interest form: https://developers.openai.com/siwc/token-sharing-open-source
- Rejected, official programs on the server (`claude`, `codex`, `agy`): built, then removed at the owner's request.
- Rejected, AI jobs on the app server so that they survive a closed browser: the owner chose the service worker, because the keys stay on the device. The accepted limit is that the browser can stop the worker some minutes after the last tab closes.
- Rejected, ChatGPT plan in the browser (`@tanstack/ai-openai/siwc`): it worked against a fake OpenAI, but only at `localhost` or `127.0.0.1`, and each reload ended the sign-in. Reconsider it only if OpenAI approves the hosted app.
- Rejected, `@tanstack/ai-react`: its hooks keep the answer in a mounted component. Answers here must be saved, synced and visible on other devices.

### How to apply
- Read the linked terms again before you reopen one of these options.

Related: [[ai-access]]
