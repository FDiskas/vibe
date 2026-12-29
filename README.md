# Vibe idėjos

A local-first board that turns a raw idea into a precise product description for an AI agent, and then helps you verify the result. The interface is in Lithuanian.

- Ideas live in the browser (Evolu, SQLite). The board works without a network.
- Devices sync through an Evolu relay, which sees only encrypted data.
- AI requests go from the browser straight to the provider, with the user's own key.
- The app server (Bun) only serves files and hands over pairing codes. It gets no ideas and no keys, so many people can use one small server.

## Start

You need [Bun](https://bun.com) 1.4.4 or newer.

```bash
bun install
cp .env.example .env   # then set the values
bun run dev            # http://localhost:3000
```

| Command | Result |
| --- | --- |
| `bun run dev` | Development server with hot reload |
| `bun run build` | Production files in `dist/` |
| `bun run start` | Production server; needs a build first |
| `bun run test` | Unit tests |
| `bun run e2e` | Browser tests with a fake AI provider; needs a build, Docker and Chrome |
| `bun run verify` | Type check, lint, unit tests and build |

`.env.example` describes every environment variable.

## Docker Compose

```bash
docker compose up --build
```

This starts the app on port 3000 and the relay on port 4000. If a port is taken, set `APP_PORT` or `RELAY_PORT` in `.env`. After a change of `RELAY_PORT`, change `EVOLU_RELAY_URL` too, because the browser uses that address.

The `evolu-relay-data` volume holds the encrypted database of the relay. The app itself stores nothing on the server.

## Dokploy

1. Create a **Compose** service from this repository. Set the compose path to `docker-compose.dokploy.yml`.
2. In **Environment**, set `EVOLU_RELAY_URL=wss://relay.example.com`.
3. In **Domains**, add one domain for `app` (port 3000) and one for `evolu-relay` (port 4000). Turn on HTTPS for both.
4. Deploy.

Anyone who opens the address can make an account. Each account may keep up to `EVOLU_RELAY_MAX_OWNER_BYTES` on the relay (1 GiB by default), so choose a value that fits your disk.

If your relay already runs somewhere else, delete the `evolu-relay` service from the file and set `EVOLU_RELAY_URL` to the address of your relay.

HTTPS is required outside `localhost`. The browser database, the service worker and the clipboard work only on a secure page, and a secure page can connect only to a `wss://` relay. Any other reverse proxy works too when it passes WebSocket connections to the relay.

### Updates

Every build has a new id. The Evolu workers and the service worker cache carry it, so old and new files never mix. An open app looks for a new version every 5 minutes, when the tab becomes visible and when the network returns. It then reloads itself. If an AI job is running, it waits for the end of the job.

## AI providers

Each user connects their own account in **Nustatymai → DI**. The browser sends AI requests straight to the provider, so the app server never sees a key or an answer.

| Provider | Sign-in | Cost |
| --- | --- | --- |
| OpenRouter (Claude, GPT, Gemini and others) | Allow access in the window that opens. The key arrives by itself | OpenRouter credits |
| Anthropic, OpenAI, Google Gemini | Create a key in the window that opens and paste it | Per use, at the provider |
| OpenAI-compatible | Address and optional key | Depends on the service |

An OpenAI-compatible service must allow requests from other websites (CORS). For Ollama on your own computer, set `OLLAMA_ORIGINS` to the address of this app. The address must start with `https://`, `http://localhost` or `http://127.0.0.1`.

### Why there are no subscriptions

- [Anthropic](https://code.claude.com/docs/en/legal-and-compliance) and [Google](https://antigravity.google/terms) do not let other apps use a subscription login, also when it stays on the user's device.
- [OpenAI](https://developers.openai.com/siwc/token-sharing-open-source) allows it only when the app runs on the user's own computer. A hosted app must complete OpenAI's interest form first.

### Keys

- Keys are rows in the Evolu database of the browser. They sync to the user's other devices with end-to-end encryption, so the relay cannot read them.
- Keys are not part of exports, backups or job logs.
- Evolu keeps the history of deleted rows. To stop a key for certain, revoke it at the provider.
- The recovery phrase opens everything, including the keys. Keep it like a password.
- The security policy lets the page run only its own scripts. It allows connections to any `https` address, because users can enter their own AI service.

## More devices

**Nustatymai → Duomenys** offers two ways:

- **QR code.** Scan it with the phone camera. The link holds a 22-character code, works once and expires after 2 minutes. The browser encrypts the account data with a key made from that code. The server keeps only the encrypted text, in memory. The code follows `#` in the link, so it does not reach the server with the page request.
- **Recovery phrase.** It works without the app server's help, also after you lose every device.

A restart of the app server cancels QR codes that are still open. Run one instance of the app, because codes are not shared between instances.

## Backup

- **Atsisiųsti kopiją** saves all tables and images in one JSON file, without keys and without deleted items. **Atkurti iš kopijos** shows a preview first. The same file can be imported again without making copies.
- Back up the relay volume too if you want to keep the sync history. Without the relay, each device still has all of its data.

## Structure

| Folder | Content |
| --- | --- |
| `src/shared` | Common facts: statuses, limits, providers, the API contract, secret removal |
| `src/server` | Bun server, oRPC router, pairing store |
| `src/features/ai` | AI requests from the browser, with one adapter for each provider |
| `src/db` | Evolu schema and queries |
| `src/features/<domain>` | One folder per domain, with its logic, store and components |
| `src/app` | Shell, routes, theme, update handling |
| `src/components` | shadcn/ui parts and the Markdown editor and viewer |
| `build` | Production build and the Evolu worker files |
| `tests`, `tests/e2e` | Unit tests and browser tests |

### Data model

`idea` is the parent of `question`, `ideaComment`, `glossaryTerm`, `conflict`, `verificationItem`, `proposal`, `analysisReport`, `attachment` and `jobLog`. `comment` belongs to a question. `attachmentChunk` holds the bytes of an attachment in parts of 192 KB, because the relay limits the size of one change. `setting` and `credential` belong to the account.

## Design choices

- **AI jobs run in the service worker, outside the page.** They are stored as `jobLog` rows. A reload does not cancel a request and does not send it again: the page runs the job from its start, and the worker returns the running or stored answer. The worker keeps the answer on the device, without the key, until a page collects it.
- **The browser limits background work.** After the last tab closes, the browser can stop the worker, usually within minutes. Such a job shows as interrupted and waits for the user, because a new request can cost money.
- **Stopping a job** changes its `jobLog` row, so it works from any tab or device. "Sustabdyti DI darbus" in the header stops all jobs.
- **`bun run dev` has no service worker.** There, requests run in the page, and a reload interrupts them.
- **`@tanstack/ai` runs without `@tanstack/ai-react`.** The React hooks keep a chat in the memory of a component. Here an answer must be saved, synced and visible on another device, so Evolu already holds that state.
- **The consistency check** receives the description, the questions with decisions and the glossary, never the discussions.
- **The export** is built from data by code, not written by AI. "Sugeneruoti iš naujo" builds it again and runs the consistency check. An accepted correction from the analysis replaces only the description part, and it is dropped when the description or a decision changes.
- **A finding that is imported again** after it was marked done goes back to waiting. A rejected finding stays rejected.
- **Deleted ideas** go to the trash and can be restored.
- **Cards move** by drag, or by their menu with the keyboard.
- **Images** are reduced to at most 2560 px. Identical files are stored once.
- **Text alignment** is saved as `<p align="…">`, because Markdown has no alignment for paragraphs.
