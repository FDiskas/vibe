import path from "node:path";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { ACCESS_TOKEN_HEADER, RPC_PATH } from "@/shared/api-paths";
import { MAX_REQUEST_BYTES } from "@/shared/limits";
import { sanitizeSecrets } from "@/shared/sanitize";
import { loadConfig } from "./config";
import { createPairingStore } from "./pairing-store";
import { router } from "./router";
import { createSecurityHeaders, withHeaders } from "./security-headers";
import { createStaticHandler, loadBuildId } from "./static-assets";

const DIST_DIR = path.resolve(process.env.DIST_DIR ?? path.join(import.meta.dir, "../../dist"));
const isProduction = process.env.NODE_ENV === "production";

const config = loadConfig(process.env);
const buildId = isProduction ? await loadBuildId(DIST_DIR) : "dev";
const pairings = createPairingStore();

const rpcHandler = new RPCHandler(router, {
  interceptors: [
    onError((error) => {
      const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      console.error(sanitizeSecrets(message));
    }),
  ],
});

const handleRpc = async (request: Request): Promise<Response> => {
  const { response } = await rpcHandler.handle(request, {
    prefix: RPC_PATH,
    context: {
      config,
      buildId,
      pairings,
      accessToken: request.headers.get(ACCESS_TOKEN_HEADER),
    },
  });
  return response ?? new Response("Not found", { status: 404 });
};

const healthRoute = () => Response.json({ status: "ok" });
const rpcRoute = (request: Request, server: Bun.Server<undefined>): Promise<Response> => {
  // AI answers take minutes, so the default idle limit of the server must not cut them.
  server.timeout(request, 0);
  return handleRpc(request);
};

const startProduction = async () => {
  const serveStatic = await createStaticHandler(DIST_DIR);
  const headers = createSecurityHeaders(config);
  return Bun.serve({
    port: config.port,
    maxRequestBodySize: MAX_REQUEST_BYTES,
    routes: { "/health": healthRoute, [`${RPC_PATH}/*`]: rpcRoute },
    fetch: (request) => withHeaders(serveStatic(new URL(request.url).pathname), headers),
  });
};

const startDevelopment = async () => {
  const [{ default: page }, { buildEvoluAssets, EVOLU_ASSET_PREFIX }] = await Promise.all([
    import("../index.html"),
    import("../../build/evolu-assets"),
  ]);
  const assets = await buildEvoluAssets();
  return Bun.serve({
    port: config.port,
    maxRequestBodySize: MAX_REQUEST_BYTES,
    development: { hmr: true, console: true },
    routes: {
      "/health": healthRoute,
      [`${RPC_PATH}/*`]: rpcRoute,
      [`${EVOLU_ASSET_PREFIX}:name`]: (request: Bun.BunRequest) => {
        const { name } = request.params as { name: string };
        const asset = assets.get(name);
        return asset ? new Response(asset) : new Response("Not found", { status: 404 });
      },
      "/*": page,
    },
  });
};

const server = await (isProduction ? startProduction() : startDevelopment());
console.log(`Vibe idėjos: ${server.url} (sync relay: ${config.relayUrl ?? "off"})`);

const shutdown = async (): Promise<void> => {
  await server.stop(true);
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
