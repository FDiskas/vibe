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
- Settings show two separate ways in, each with its own title, instruction and button. "Prisijungti per OpenRouter" returns a key by itself (OAuth PKCE). "API raktas" opens the key page of the provider, and the user pastes the key. Choosing a provider in the list opens no window.
- No subscription sign-in for any provider: OpenRouter sign-in, and an API key for all others.
- Provider calls use `@tanstack/ai` with its adapters.

### Why
- The app is public. A program on the server has one login, so it cannot serve many people.
- The limits on subscriptions and the rejected options are in [[ai-rejected-options]].

### How to apply
- A button that only opens a key page must not say "Prisijungti".
- Show the original provider error in every place, with advice from `src/features/ai/explain-ai-error.ts`. Do not name a limit unless the error names it.
- Do not send a key to the app server, also not in a header or a log. `tests/e2e/sign-in.ts` checks this.
- A job runs again from its start after a reload, and equal requests get the stored answer. In a job handler, change data only after the AI call, or in a repeatable way. Keep times and random values out of the prompt.
- Never write a request to storage. It holds the key. `RunRecord` keeps answers only.
- Provider libraries reach the worker as one classic script (`provider-script.ts`), because a service worker cannot use `import()`.
- Keep `debug: false` in `completion.ts`. The library otherwise writes raw provider errors to the console.
- Keep `auth: "api-key"` for Anthropic. The library otherwise presents an `sk-ant-oat` token as Claude Code.
- The adapters need `dangerouslyAllowBrowser`. A new provider must allow browser requests (CORS).
- The security policy allows `connect-src https:`, because users enter their own endpoint. Never loosen `script-src`, which protects the keys.
- Real provider answers and the real OpenRouter page are not covered by tests. Check them by hand after a change in `src/features/ai/providers`.

Related: [[stack-decisions]], [[ai-rejected-options]]
