# The base image has the same tag as in the filmai project, so one server stores its layers once.
FROM oven/bun:1.4-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json bunfig.toml ./
COPY build ./build
COPY src ./src
# Every image gets a new build id, so open browsers notice the deployment and update their workers.
RUN bun run build

FROM oven/bun:1.4-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY tsconfig.json ./
COPY src/server ./src/server
COPY src/shared ./src/shared
COPY --from=build /app/dist ./dist
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "process.exit((await fetch('http://localhost:${PORT}/health')).ok ? 0 : 1)"

CMD ["bun", "src/server/index.ts"]
