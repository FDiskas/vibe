import path from "node:path";
export async function inferenceAssets() {
  const root = path.resolve(import.meta.dir, "..");
  const { outputs } = await Bun.build({
    entrypoints: [path.join(root, "src/features/local/worker.ts")],
    target: "browser",
    minify: true,
    format: "esm",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  const files = new Map<string, Blob>([["worker.js", outputs[0]!]]);
  for (const ext of ["mjs", "wasm"]) {
    const name = "ort-wasm-simd-threaded.asyncify." + ext;
    files.set(name, Bun.file(path.join(root, "node_modules/onnxruntime-web/dist", name)));
  }
  return files;
}
