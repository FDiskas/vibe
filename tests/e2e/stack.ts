import path from "node:path";
import type { Browser } from "playwright";
import { startFakeAi, type FakeAi } from "./fake-ai";
import { check, openBrowser, outDir, problems, results } from "./harness";
import { createRelay } from "./relay";
import { waitUntilReady } from "./wait-until-ready";

const DEFAULT_FIRST_PORT = 3100;
/** Another first port lets a run live next to the containers and servers of an earlier one. */
const FIRST_PORT = Number(process.env.E2E_FIRST_PORT ?? DEFAULT_FIRST_PORT);
const RUN_SUFFIX = FIRST_PORT === DEFAULT_FIRST_PORT ? "" : `-${FIRST_PORT}`;
const PORTS_PER_STACK = 10;
/** The browser itself logs the answer to a forced failure, an unreachable relay and a lost network. */
const EXPECTED_PROBLEMS =
  /400 \(Bad Request\)|401 \(Unauthorized\)|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE/;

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
  /** False for a scenario on one device that syncs nothing, so it also runs without Docker. */
  readonly hasRelay?: boolean;
}

const startStack = async ({ name, portOffset, hasRelay = true }: StackOptions) => {
  const port = FIRST_PORT + portOffset * PORTS_PER_STACK;
  const [aiPort, relayPort, containerPort] = [port + 1, port + 2, port + 3];
  const url = `http://localhost:${port}`;
  const relay = createRelay({
    name: `vibe-e2e-${name}${RUN_SUFFIX}`,
    port: relayPort,
    containerPort,
  });
  let log = "";

  const startServer = (distDir?: string) => {
    const server = Bun.spawn(["bun", "src/server/index.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "production",
        PORT: String(port),
        EVOLU_RELAY_URL: `ws://localhost:${relayPort}`,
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

  const ai = startFakeAi(aiPort);
  let server = startServer();
  const browser = await openBrowser();
  const stop = () =>
    Promise.all([browser.close(), server.stop(), ai.stop(), hasRelay && relay.remove()]);
  try {
    await Promise.all([hasRelay && relay.connect(), waitUntilReady(url)]);
  } catch (error) {
    await stop();
    throw error;
  }
  const stack: Stack = {
    url,
    ai,
    browser,
    startRelay: relay.connect,
    stopRelay: relay.disconnect,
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
