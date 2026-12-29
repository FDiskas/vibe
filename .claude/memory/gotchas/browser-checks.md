---
name: browser-checks
description: How to check the app in a browser without wrong results or data on the wrong relay
keywords: [e2e, playwright, chrome, relay, env, port, dialog, toast, paste]
updated: 2026-12-29
---

### Rule / Fact
- `bun run e2e` tests `dist/`, so run `bun run build` first. It needs Docker and an installed Chrome, and uses ports from 3100. `E2E_FIRST_PORT` moves the ports and renames the relay containers.
- Playwright starts the installed Chrome (`channel: "chrome"`). Its own Chromium is not downloaded.
- Bun loads `.env` by itself. A server that is started without an explicit `EVOLU_RELAY_URL` syncs to the relay from `.env`.

### Why
Test accounts that reach a real relay stay there. The e2e stack starts its own relay for each scenario to prevent that.

### How to apply
- In a manual check, always set `EVOLU_RELAY_URL` to a test relay.
- A scenario with `hasRelay: false`, such as `e2e:contradictions` or `e2e:technology`, runs without Docker. Use it for a scenario on one device that syncs nothing.
- `tests/e2e/fake-local.ts` replaces WebGPU and the inference worker. It does not test a real local model.
- Text in a closed `<details>` is absent from `innerText`. Open it first (`openBlock`), or read `textContent`.
- Wait until a dialog is detached before the next click. A click during its exit animation is lost.
- `getByRole` with a name matches part of the name. An AI button and its tier menu share a label, so use `button()` from `page-actions.ts`. For the provider's model list use `openModelList()`.
- An open modal dialog hides the page from `getByRole`. If a visible link is "not found", look for the welcome dialog first.
- The 400 or 401 of a forced AI failure and a refused relay connection are expected console errors.
- Run `bun run e2e` after a change in stores, sync, pairing or the service worker. Unit tests do not run Evolu in a browser.
- Do not restart the relay container to simulate an outage. Docker Desktop can leave its port open but dead, also for a new container. `tests/e2e/relay.ts` cuts the connection with a proxy instead.

Related: [[evolu-gotchas]]
