import { cp, rm } from "node:fs/promises";
import path from "node:path";
import tailwind from "bun-plugin-tailwind";
import { buildEvoluAssets, EVOLU_ASSET_PREFIX, evoluAssetsPlugin } from "./evolu-assets";

const root = path.resolve(import.meta.dir, "..");
const outdir = path.resolve(process.env.DIST_DIR ?? path.join(root, "dist"));
const buildId = process.env.VIBE_BUILD_ID;
if (!buildId) throw new Error("Start the build with `bun run build`, which sets VIBE_BUILD_ID.");

const NOT_PRECACHED = /(?:\.map|build\.json|sw\.js)$/;

const buildApp = () =>
  Bun.build({
    entrypoints: [path.join(root, "src/index.html")],
    outdir,
    target: "browser",
    minify: true,
    splitting: true,
    publicPath: "/",
    sourcemap: "none",
    naming: {
      chunk: "assets/[name]-[hash].[ext]",
      asset: "assets/[name]-[hash].[ext]",
    },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    plugins: [tailwind, evoluAssetsPlugin],
  });

const writeEvoluAssets = async (): Promise<void> => {
  const assets = await buildEvoluAssets();
  await Promise.all(
    [...assets].map(([name, asset]) =>
      Bun.write(path.join(outdir, EVOLU_ASSET_PREFIX, name), asset),
    ),
  );
};

/** Bun would try to bundle these files, and their addresses must stay the same between builds. */
const HEAD_LINKS =
  '<link rel="manifest" href="/manifest.webmanifest" /><link rel="icon" href="/icons/icon-192.png" /><link rel="apple-touch-icon" href="/icons/icon-192.png" />';

const addHeadLinks = async (): Promise<void> => {
  const file = path.join(outdir, "index.html");
  await Bun.write(file, (await Bun.file(file).text()).replace("</head>", `${HEAD_LINKS}</head>`));
};

const listPrecachedUrls = async (): Promise<string[]> => {
  const files = await Array.fromAsync(new Bun.Glob("**/*").scan(outdir));
  return files
    .filter((file) => !NOT_PRECACHED.test(file))
    .map((file) => `/${file.replaceAll("\\", "/")}`);
};

const buildServiceWorker = async (): Promise<void> => {
  await Bun.build({
    entrypoints: [path.join(root, "src/sw.ts")],
    outdir,
    target: "browser",
    minify: true,
    naming: "[name].[ext]",
    define: {
      __BUILD_ID__: JSON.stringify(buildId),
      __PRECACHE__: JSON.stringify(await listPrecachedUrls()),
    },
  });
};

await rm(outdir, { recursive: true, force: true });
const app = await buildApp();
await Promise.all([
  writeEvoluAssets(),
  cp(path.join(root, "src/public"), outdir, { recursive: true }),
  addHeadLinks(),
]);
await buildServiceWorker();
await Bun.write(path.join(outdir, "build.json"), JSON.stringify({ buildId }));

const KIB = 1024;
for (const { path: file, size } of app.outputs) {
  console.log(`${path.relative(outdir, file).padEnd(40)} ${(size / KIB).toFixed(1)} KB`);
}
console.log(`Build ${buildId}`);
