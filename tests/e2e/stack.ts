import path from "node:path";
import { $ } from "bun";
import type { Browser } from "playwright";
import { startFakeAi, type FakeAi } from "./fake-ai";
import { check, openBrowser, outDir, problems, results } from "./harness";

const FIRST_PORT = 3100;
const PORTS_PER_STACK = 10;
const RELAY_IMAGE = "docker.io/evoluhq/relay:4.3.7";
const START_TIMEOUT_MS = 20_000;
export const ACCESS_TOKEN = "e2e-access-token";
/** The browser itself logs the answer to a forced failure and an unreachable relay. */
const EXPECTED_PROBLEMS = /502 \(Bad Gateway\)|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE/;

export interface Stack {
  readonly url: string;
  readonly ai: FakeAi;
  readonly browser: Browser;
  startRelay(): Promise<void>;
  stopRelay(): Promise<void>;
  /** Replaces the running server with one that serves another build. */
  deploy(distDir: string): Promise<void>;
  readServerLog(): Promise<string>;
}

interface StackOptions {
  readonly name: string;
  readonly portOffset: number;
}

const waitUntilReady = async (url: string): Promise<void> => {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (
      await fetch(`${url}/health`).then(
        ({ ok }) => ok,
        () => false,
      )
    )
      return;
    await Bun.sleep(100);
  }
  throw new Error(`${url} did not start`);
};

const startStack = async ({ name, portOffset }: StackOptions) => {
  const port = FIRST_PORT + portOffset * PORTS_PER_STACK;
  const [aiPort, relayPort] = [port + 1, port + 2];
  const url = `http://localhost:${port}`;
  const relay = `vibe-e2e-${name}`;
  let log = "";

  const startServer = (distDir?: string) => {
    const server = Bun.spawn(["bun", "src/server/index.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(port),
        EVOLU_RELAY_URL: `ws://localhost:${relayPort}`,
        APP_ACCESS_TOKEN: ACCESS_TOKEN,
        ALLOW_PRIVATE_AI_ENDPOINTS: "true",
        ...(distDir && { DIST_DIR: distDir }),
      },
      stdout: "ignore",
      stderr: "pipe",
    });
    const logged = new Response(server.stderr).text().then((text) => {
      log += text;
    });
    const stop = async (): Promise<void> => {
      server.kill();
      await logged;
    };
    return { stop };
  };

  const startRelay = async (): Promise<void> => {
    await $`docker run -d --rm --name ${relay} -p ${relayPort}:4000 ${RELAY_IMAGE}`.quiet();
    await waitUntilReady(`http://localhost:${relayPort}`).catch(async (error: unknown) => {
      const relayLog = await $`docker logs ${relay}`.quiet().nothrow();
      throw new Error(`${String(error)}\n${relayLog.stdout}${relayLog.stderr}`);
    });
  };
  const stopRelay = async (): Promise<void> => {
    await $`docker rm -f ${relay}`.quiet().nothrow();
  };

  const ai = startFakeAi(aiPort);
  let server = startServer();
  const browser = await openBrowser();
  const stop = () => Promise.all([browser.close(), server.stop(), ai.stop(), stopRelay()]);
  try {
    await stopRelay(); // An interrupted run may have left its relay behind.
    await Promise.all([startRelay(), waitUntilReady(url)]);
  } catch (error) {
    await stop();
    throw error;
  }
  const stack: Stack = {
    url,
    ai,
    browser,
    startRelay,
    stopRelay,
    deploy: async (distDir) => {
      await server.stop();
      server = startServer(distDir);
      await waitUntilReady(url);
    },
    readServerLog: async () => {
      await server.stop();
      return log;
    },
  };
  return { stack, stop };
};

/** Runs one scenario against its own servers, always stops them, and exits with the result. */
export const runWithStack = async (
  options: StackOptions,
  scenario: (stack: Stack) => Promise<void>,
): Promise<never> => {
  const { stack, stop } = await startStack(options);
  try {
    await scenario(stack);
  } catch (error) {
    check(`${options.name} reached its end`, false, error instanceof Error ? error.message : error);
    const pages = stack.browser.contexts().flatMap((context) => context.pages());
    await Promise.all(
      pages.map((page, index) =>
        page.screenshot({
          path: path.join(outDir, `failure-${options.name}-${index}.png`),
        }),
      ),
    );
  } finally {
    await stop();
  }
  const unexpected = problems.filter((text) => !EXPECTED_PROBLEMS.test(text));
  check(
    `${options.name}: no errors in the browser console`,
    unexpected.length === 0,
    unexpected.join(" | "),
  );
  const failed = results.filter(({ isPassed }) => !isPassed).length;
  console.log(`${options.name}: ${results.length - failed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
};
