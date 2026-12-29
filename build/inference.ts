import path from "node:path";

/** One worker for each runtime, so a device loads only the runtime of its model. */
const WORKERS = ["worker", "webllm-worker"];

export async function inferenceAssets() {
  const root = path.resolve(import.meta.dir, "..");
  const { outputs } = await Bun.build({
    entrypoints: WORKERS.map((name) => path.join(root, "src/features/local", `${name}.ts`)),
    target: "browser",
    minify: true,
    format: "esm",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  const files = new Map<string, Blob>(
    outputs.map((output) => [path.basename(output.path), output]),
  );
  for (const ext of ["mjs", "wasm"]) {
    const name = "ort-wasm-simd-threaded.asyncify." + ext;
    files.set(name, Bun.file(path.join(root, "node_modules/onnxruntime-web/dist", name)));
  }
  return files;
}
