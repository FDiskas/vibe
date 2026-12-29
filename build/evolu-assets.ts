import path from "node:path";
import type { BunPlugin } from "bun";

const projectRoot = path.resolve(import.meta.dir, "..");
const evoluPackages = path.join(projectRoot, "node_modules", "@evolu");
const workerSourceDir = path.join(evoluPackages, "web", "dist", "src", "local-first");
const wasmSource = path.join(evoluPackages, "sqlite-wasm", "dist", "wasm", "sqlite3.wasm");
const WORKER_NAMES = ["Db.worker.js", "Shared.worker.js"] as const;
const WASM_NAME = "sqlite3.wasm";

/**
 * Evolu detects a new build by its worker URL. The path therefore holds the id of
 * this build, so every deployment replaces the workers in all open tabs.
 */
const buildId = process.env.VIBE_BUILD_ID ?? "dev";

export const EVOLU_ASSET_PREFIX = `/evolu/${buildId}/`;

const replaceAssetUrls = (
  source: string,
  replacements: ReadonlyArray<readonly [original: string, assetName: string]>,
): string =>
  replacements.reduce((code, [original, assetName]) => {
    if (!code.includes(original)) {
      throw new Error(`Evolu changed how it loads ${assetName}. Update build/evolu-assets.ts.`);
    }
    return code.replaceAll(
      original,
      `new URL("${EVOLU_ASSET_PREFIX}${assetName}", self.location.origin)`,
    );
  }, source);

/** Bun does not bundle `new URL("x.worker.js", import.meta.url)`, so point it at served files. */
export const evoluAssetsPlugin: BunPlugin = {
  name: "evolu-assets",
  setup(build) {
    build.onLoad(
      {
        filter: /@evolu[\\/]web[\\/]dist[\\/]src[\\/]local-first[\\/]Evolu\.js$/,
      },
      async (args) => ({
        loader: "js",
        contents: replaceAssetUrls(
          await Bun.file(args.path).text(),
          WORKER_NAMES.map((name) => [`new URL("${name}", import.meta.url)`, name] as const),
        ),
      }),
    );
    build.onLoad(
      { filter: /@evolu[\\/]sqlite-wasm[\\/]dist[\\/]src[\\/]WasmUrl\.js$/ },
      async (args) => ({
        loader: "js",
        contents: replaceAssetUrls(await Bun.file(args.path).text(), [
          [`new URL("../wasm/${WASM_NAME}", import.meta.url)`, WASM_NAME],
        ]),
      }),
    );
  },
};

export default evoluAssetsPlugin;

/** Bundles the Evolu workers and returns every asset by file name. */
export const buildEvoluAssets = async (): Promise<Map<string, Blob>> => {
  const result = await Bun.build({
    entrypoints: WORKER_NAMES.map((name) => path.join(workerSourceDir, name)),
    target: "browser",
    minify: true,
    naming: "[name].[ext]",
    plugins: [evoluAssetsPlugin],
  });
  const workers = result.outputs.map((output) => [path.basename(output.path), output] as const);
  return new Map<string, Blob>([...workers, [WASM_NAME, Bun.file(wasmSource)]]);
};
