---
name: ai-access
description: AI runs in the browser (jobs in the service worker) with the user's own key; why there are no subscriptions and no AI on the server
keywords: [service worker, background, reload, cancel, claude, chatgpt, siwc, codex, gemini, subscription, prenumerata, oauth, pkce, openrouter, api key, cors, tanstack, ai-react, terms, multi-user]
source: repository owner - many unknown users, no CLI on the server, tokens only at the client, minimal server load
updated: 2026-12-29
---

### Rule / Fact
- The browser calls the AI provider directly (`src/features/ai/ask-provider.ts`). Jobs do it in the service worker (`src/features/ai/background`), so a reload does not cancel them. The app server has no AI code, no keys and no access token.
- Keys and OAuth tokens stay on the user's devices and sync only end-to-end encrypted through Evolu.
- Sign-in opens a separate window. OpenRouter returns a key by itself (OAuth PKCE). Anthropic, OpenAI and Gemini open their key page, and the user pastes the key.
- No subscription sign-in for any provider: OpenRouter sign-in, and an API key for all others.
- Provider calls use `@tanstack/ai` with its adapters.

### Why
- The app is public. A program on the server has one login, so it cannot serve many people.
- Limits on subscriptions come from the providers. That the app is offline-first, or that the token stays with the user, does not change them:
  - Anthropic forbids other apps to offer or hold a Claude login: https://code.claude.com/docs/en/legal-and-compliance
  - Google forbids its login outside its own program: https://antigravity.google/terms. A pilot allows only listed apps: https://aistudio.google.com/docs/google-ai-plan-in-other-apps
  - OpenAI returns only to `127.0.0.1`, asks to keep tokens out of browser storage, and asks a hosted app to complete its interest form: https://developers.openai.com/siwc/token-sharing-open-source
- Rejected, official programs on the server (`claude`, `codex`, `agy`): built, then removed at the owner's request.
- Rejected, AI jobs on the app server so that they survive a closed browser: the owner chose the service worker, because the keys stay on the device. The accepted limit is that the browser can stop the worker some minutes after the last tab closes.
- Rejected, ChatGPT plan in the browser (`@tanstack/ai-openai/siwc`): it worked against a fake OpenAI, but only at `localhost` or `127.0.0.1`, and each reload ended the sign-in. Reconsider it only if OpenAI approves the hosted app.
- Rejected, `@tanstack/ai-react`: its hooks keep the answer in a mounted component. Answers here must be saved, synced and visible on other devices.

### How to apply
- Do not send a key to the app server, also not in a header or a log. `tests/e2e/sign-in.ts` checks this.
- A job runs again from its start after a reload, and equal requests get the stored answer. In a job handler, change data only after the AI call, or in a repeatable way. Keep times and random values out of the prompt.
- Never write a request to storage. It holds the key. `RunRecord` keeps answers only.
- Provider libraries reach the worker as one classic script (`provider-script.ts`), because a service worker cannot use `import()`.
- Keep `debug: false` in `completion.ts`. The library otherwise writes raw provider errors to the console.
- Keep `auth: "api-key"` for Anthropic. The library otherwise presents an `sk-ant-oat` token as Claude Code.
- The adapters need `dangerouslyAllowBrowser`. A new provider must allow browser requests (CORS).
- The security policy allows `connect-src https:`, because users enter their own endpoint. Never loosen `script-src`, which protects the keys.
- Real provider answers and the real OpenRouter page are not covered by tests. Check them by hand after a change in `src/features/ai/providers`.

Related: [[stack-decisions]]
