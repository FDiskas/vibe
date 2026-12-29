# Vibe idėjos

A local-first board that turns a raw idea into a precise product description for an AI agent, and then helps you verify the result. The interface is in Lithuanian.

- Ideas live in the browser (Evolu, SQLite). The board works without a network.
- Devices sync through an Evolu relay, which sees only encrypted data.
- The app server (Bun) serves the page, forwards AI requests and hands over pairing codes. It stores no ideas and no keys.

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

Two volumes hold data:

- `evolu-relay-data`: the encrypted database of the relay.
- `ai-client-home`: the sign-in of the AI client programs.

## Dokploy

1. Create a **Compose** service from this repository. Set the compose path to `docker-compose.dokploy.yml`.
2. In **Environment**, set:
   - `EVOLU_RELAY_URL=wss://relay.example.com`
   - `APP_ACCESS_TOKEN`: a long random text, for example from `openssl rand -base64 32`
3. In **Domains**, add one domain for `app` (port 3000) and one for `evolu-relay` (port 4000). Turn on HTTPS for both.
4. Deploy.

If your relay already runs somewhere else, delete the `evolu-relay` service from the file and set `EVOLU_RELAY_URL` to the address of your relay.

HTTPS is required outside `localhost`. The browser database, the service worker and the clipboard work only on a secure page, and a secure page can connect only to a `wss://` relay. Any other reverse proxy works too when it passes WebSocket connections to the relay and does not cut AI answers, which can take minutes.

### Updates

Every build has a new id. The Evolu workers and the service worker cache carry it, so old and new files never mix. An open app looks for a new version every 5 minutes, when the tab becomes visible and when the network returns. It then reloads itself. If an AI job is running, it waits for the end of the job.

## AI providers

Choose one in **Nustatymai → DI**.

| Provider | Sign-in | Cost |
| --- | --- | --- |
| Claude subscription | Official `claude` program on the server | Your Claude plan |
| ChatGPT subscription | Official `codex` program on the server | Your ChatGPT plan |
| Gemini subscription | Official `agy` (Antigravity) program on the server | Your Google AI Pro or Ultra plan |
| OpenRouter | OAuth or API key | Per use |
| Anthropic, OpenAI, Gemini | API key | Per use |
| OpenAI-compatible | Address and optional key | Depends on the server |

### Subscription sign-in

The subscription options work only when `APP_ACCESS_TOKEN` is set, because they use your personal plan. Sign in once in the terminal of the app container (in Dokploy: **Terminal**):

```bash
claude auth login
codex login --device-auth
agy login --no-browser
```

The sign-in stays in the `ai-client-home` volume. For Claude you can instead set `CLAUDE_CODE_OAUTH_TOKEN` to the result of `claude setup-token`.

`agy` prints a link. Open it on any device, sign in with a personal Google account and paste the code back. Without the image, install `agy` 1.6 or later yourself.

The app runs the unmodified programs and never reads their tokens. Use this only for yourself: do not let other people work through your subscription, and check that the current terms of your plan allow this use.

### Keys

- API keys and the OpenRouter token are rows in the Evolu database, so they sync to your devices with end-to-end encryption.
- The browser sends a key to the app server with each AI request. The server uses it once and does not store or log it.
- Keys are not part of exports, backups or job logs.
- Evolu keeps the history of deleted rows. To stop a key for certain, revoke it at the provider.
- The recovery phrase opens everything, including the keys. Keep it like a password.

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
| `src/shared` | Facts used by both sides: statuses, limits, providers, the API contract, secret removal |
| `src/server` | Bun server, oRPC router, AI adapters, pairing store |
| `src/db` | Evolu schema and queries |
| `src/features/<domain>` | One folder per domain, with its logic, store and components |
| `src/app` | Shell, routes, theme, update handling |
| `src/components` | shadcn/ui parts and the Markdown editor and viewer |
| `build` | Production build and the Evolu worker files |
| `tests`, `tests/e2e` | Unit tests and browser tests |

### Data model

`idea` is the parent of `question`, `ideaComment`, `glossaryTerm`, `conflict`, `verificationItem`, `proposal`, `analysisReport`, `attachment` and `jobLog`. `comment` belongs to a question. `attachmentChunk` holds the bytes of an attachment in parts of 192 KB, because the relay limits the size of one change. `setting` and `credential` belong to the account.

## Design choices

- **AI jobs run in the open tab.** They are stored as `jobLog` rows. After a reload, an unfinished job shows as interrupted and waits for the user. Nothing restarts by itself.
- **`@tanstack/ai` runs on the server, without `@tanstack/ai-react`.** The React hooks keep a chat in the memory of a component. Here an answer must be saved, synced and visible on another device, so Evolu already holds that state.
- **The consistency check** receives the description, the questions with decisions and the glossary, never the discussions.
- **The export** is built from data by code, not written by AI. "Sugeneruoti iš naujo" builds it again and runs the consistency check. An accepted correction from the analysis replaces only the description part, and it is dropped when the description or a decision changes.
- **A finding that is imported again** after it was marked done goes back to waiting. A rejected finding stays rejected.
- **Deleted ideas** go to the trash and can be restored.
- **Cards move** by drag, or by their menu with the keyboard.
- **Images** are reduced to at most 2560 px. Identical files are stored once.
- **Text alignment** is saved as `<p align="…">`, because Markdown has no alignment for paragraphs.
