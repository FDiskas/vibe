const COMPOSE = ["docker", "compose", "-f", "docker-compose.dev.yml"];
const DEFAULT_RELAY_PORT = "4000";
const RELAY_CHECK_TIMEOUT_MS = 2000;

const relayUrl =
  process.env.EVOLU_RELAY_URL || `ws://localhost:${process.env.RELAY_PORT || DEFAULT_RELAY_PORT}`;

/** The relay of another project works too, because a relay keeps every account apart. */
const isRelayRunning = async (): Promise<boolean> => {
  try {
    const healthUrl = new URL("/health", relayUrl.replace(/^ws/i, "http"));
    const { ok } = await fetch(healthUrl, { signal: AbortSignal.timeout(RELAY_CHECK_TIMEOUT_MS) });
    return ok;
  } catch {
    return false;
  }
};

const startRelay = async (): Promise<boolean> => {
  if (!Bun.which("docker")) return false;
  const relay = Bun.spawn([...COMPOSE, "up", "--detach", "--wait"], {
    stdout: "inherit",
    stderr: "inherit",
  });
  return (await relay.exited) === 0;
};

const stopRelay = (): void => {
  Bun.spawnSync([...COMPOSE, "stop", "--timeout", "2"]);
};

const isRelayShared = await isRelayRunning();
const ownsRelay = !isRelayShared && (await startRelay());
if (isRelayShared) console.log(`[dev] Using the relay that already runs at ${relayUrl}`);
else if (!ownsRelay) {
  console.warn(
    "[dev] The Evolu relay did not start. Start Docker Desktop to test sync. The app works without it on one device.",
  );
}

const server = Bun.spawn(["bun", "--hot", "src/server/index.ts"], {
  stdout: "inherit",
  stderr: "inherit",
  env: { ...process.env, NODE_ENV: "development", EVOLU_RELAY_URL: relayUrl },
});

let isStopping = false;
const stopServer = (): void => {
  isStopping = true;
  server.kill();
};
process.on("SIGINT", stopServer);
process.on("SIGTERM", stopServer);

const exitCode = await server.exited;
if (ownsRelay) stopRelay();
process.exit(isStopping ? 0 : exitCode);
