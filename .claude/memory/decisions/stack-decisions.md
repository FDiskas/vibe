---
name: stack-decisions
description: Product owner's choices that override vibe-idejos-implementation-prompt.md
keywords: [bun, vite, tailwind, cn, shadcn, secrets, sync, evolu, qr, pairing, dokploy, spec]
source: repository owner, during the first implementation
updated: 2026-12-29
---

### Rule / Fact
`vibe-idejos-implementation-prompt.md` is the original spec. Where it conflicts with this list, this list wins:

- Bun bundles and serves the app. No Vite and no `@tailwindcss/vite`.
- Class names use the shadcn `cn` package (`import { cn } from "cn"`), not a local `lib/utils`.
- API keys and OAuth tokens sync through Evolu. They stay out of logs, exports and backups.
- Another browser can join by scanning a short QR code.
- Workers must update by themselves on every deployment.
- Deployment is Dokploy. See [[infrastructure]].
- The app is public, for many unknown users. The server does as little as possible: files and pairing codes only.

### Why
The owner asked for each point after the spec was written. The spec still says that keys must never be in Evolu data, so a reader of the spec alone would "fix" correct code.

### How to apply
- Do not move credentials out of Evolu because of acceptance criterion 4 in the spec.
- A new table must be safe for backup. Only `credential` is excluded.

Related: [[infrastructure]], [[ai-access]], [[evolu-gotchas]]
