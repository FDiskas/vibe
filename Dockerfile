# syntax=docker/dockerfile:1
FROM oven/bun:1.4.4-slim AS base
WORKDIR /app

FROM base AS build
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY tsconfig.json bun-env.d.ts components.json ./
COPY build ./build
COPY src ./src
# Every image gets a new build id, so open browsers notice the deployment and update their workers.
RUN bun run build

FROM base AS dependencies
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile --production

# Google ships its program as one file, so a separate stage keeps the download out of the image.
FROM base AS antigravity
COPY build/install-antigravity.ts ./
RUN bun install-antigravity.ts /opt/antigravity

FROM base AS runtime
# The official AI client programs let the owner use a subscription instead of API credits.
ARG CLAUDE_CODE_VERSION=2.1.358
ARG CODEX_VERSION=0.180.0
ENV BUN_INSTALL=/opt/bun PATH=/opt/bun/bin:/opt/antigravity:$PATH
RUN bun add --global --trust "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" "@openai/codex@${CODEX_VERSION}" \
  && rm -rf /opt/bun/install/cache
COPY --from=antigravity /opt/antigravity /opt/antigravity

ENV NODE_ENV=production PORT=3000
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json tsconfig.json ./
COPY src ./src

USER bun
# Keeps the sign-in of the AI client programs between deployments.
VOLUME ["/home/bun"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "src/server/index.ts"]
