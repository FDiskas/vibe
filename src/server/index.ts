import path from "node:path";
import { onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { RPC_PATH } from "@/shared/api-paths";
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
    context: { config, buildId, pairings },
  });
  return response ?? new Response("Not found", { status: 404 });
};

const healthRoute = () => Response.json({ status: "ok" });

const startProduction = async () => {
  const serveStatic = await createStaticHandler(DIST_DIR);
  const headers = createSecurityHeaders(config);
  return Bun.serve({
    port: config.port,
    maxRequestBodySize: MAX_REQUEST_BYTES,
    routes: { "/health": healthRoute, [`${RPC_PATH}/*`]: handleRpc },
    fetch: (request) => withHeaders(serveStatic(new URL(request.url).pathname), headers),
  });
};

const startDevelopment = async () => {
  const [{ default: page }, { buildEvoluAssets, EVOLU_ASSET_PREFIX }] = await Promise.all([
    import("../index.html"),
    import("../../build/evolu-assets"),
  ]);
  const assets = await buildEvoluAssets();
  const { inferenceAssets } = await import("../../build/inference");
  return Bun.serve({
    port: config.port,
    maxRequestBodySize: MAX_REQUEST_BYTES,
    development: { hmr: true, console: true },
    routes: {
      "/health": healthRoute,
      [`${RPC_PATH}/*`]: handleRpc,
      [`${EVOLU_ASSET_PREFIX}:name`]: (request: Bun.BunRequest) => {
        const { name } = request.params as { name: string };
        const asset = assets.get(name);
        return asset ? new Response(asset) : new Response("Not found", { status: 404 });
      },
      "/inference/:name": async (request: Bun.BunRequest) =>
        new Response((await inferenceAssets()).get(request.params.name!), {
          headers: { "cache-control": "no-store" },
        }),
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
