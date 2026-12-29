---
name: infrastructure
description: Docker, Dokploy and `bun dev` follow the filmai project; the relay can be shared because accounts never mix
keywords: [docker, dockerfile, compose, dokploy, filmai, relay, evolu, shared, ownerId, quota, image, alpine, dev, ctrl-c, sigint]
source: repository owner - same server for both projects, probably the relay of filmai
updated: 2026-12-29
---

### Rule / Fact
- The layout is the same as in https://github.com/FDiskas/filmai: `docker-compose.yml` is for Dokploy, `docker-compose.dev.yml` is the local relay that `scripts/dev.ts` starts.
- Image tags are equal in both projects: `oven/bun:1.4-alpine` and `evoluhq/relay:4`.
- Service names in `docker-compose.yml` start with `vibe-`. Projects share one Dokploy network, and a name such as `app` can reach the wrong project.
- The relay in `docker-compose.yml` is off by default (profile `relay`), because the owner plans to use the relay of filmai.

### Why
- Dokploy can reuse image layers only when the tags match.
- One relay for two apps is safe. It stores messages by `ownerId`, which comes from the random secret of the account. It does not know app names.
- With the same recovery phrase in both apps, they share one account. Evolu then keeps rows of tables that an app does not know in quarantine and does not apply them.

### How to apply
- Change an image tag in both projects together.
- Do not give a table the name of a filmai table (`profile`, `mark`, `familyAccess`, `family`, `familyInvite`, `familyMember`, `familyMark`). This keeps the case with the same phrase safe.
- `EVOLU_RELAY_MAX_OWNER_BYTES` works only in the project that runs the relay. Without it there is no limit.
- The public relay address has no port (`wss://relay.example.com`). Port 4000 is open only inside the Docker network.
- Cloudflare and browsers cache `/evolu/<build id>/` files for a year, with their headers. A change of only an environment variable keeps the build id, so a header of these files must not depend on configuration.
- To test Ctrl+C from an agent shell on Windows, first clear the inherited ignore flag with `SetConsoleCtrlHandler(NULL, FALSE)`. Otherwise the signal never arrives and a correct script looks broken.

Related: [[stack-decisions]], [[browser-checks]]
