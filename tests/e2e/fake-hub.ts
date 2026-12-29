/** The model registry, with a few models whose files the test knows. */
import type { BrowserContext } from "playwright";

const MB = 1e6;
const filesOf = (parts: ReadonlyArray<string>, bytes: number) =>
  parts.map((part) => ({ path: `onnx/${part}_q4f16.onnx`, size: bytes / parts.length }));

const VISION_PARTS = ["embed_tokens", "decoder_model_merged", "vision_encoder"];
const LISTINGS = {
  "text-generation": [
    { id: "org/Qwen-Tiny-Chat-ONNX", files: filesOf(["model"], 400 * MB) },
    { id: "org/Qwen-Huge-Chat-ONNX", files: filesOf(["model"], 40_000 * MB) },
  ],
  "image-text-to-text": [{ id: "org/Small-Vision-ONNX", files: filesOf(VISION_PARTS, 900 * MB) }],
  "any-to-any": [],
};
const FILES = new Map(
  Object.values(LISTINGS)
    .flat()
    .map(({ id, files }) => [id, files]),
);

export const installFakeHub = async (context: BrowserContext): Promise<void> => {
  await context.route("https://huggingface.co/**", async (route) => {
    const url = new URL(route.request().url());
    const task = url.searchParams.get("pipeline_tag");
    if (task) {
      const listing = LISTINGS[task as keyof typeof LISTINGS] ?? [];
      const json = listing.map(({ id, files }) => ({
        id,
        downloads: 1,
        tags: ["conversational"],
        siblings: files.map(({ path }) => ({ rfilename: path })),
      }));
      return route.fulfill({ json });
    }
    const files = [...FILES].find(([id]) => url.pathname.includes(`/${id}/tree/`))?.[1];
    return route.fulfill({ json: files ?? { max_position_embeddings: 32_768 } });
  });
};
