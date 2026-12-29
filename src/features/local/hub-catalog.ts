import { z } from "zod";
import { pickFiles } from "./hub-files";
import { nameFromId, type LocalModel } from "./local-model";

const API = "https://huggingface.co/api/models";
const MAX_LISTED = 1000;
const REQUEST_TIMEOUT_MS = 15_000;

/** The kinds of models that can answer a chat message, as the registry names them. */
const TASKS = [
  { name: "text-generation", vision: false },
  { name: "image-text-to-text", vision: true },
  { name: "any-to-any", vision: true },
] as const;

const listingSchema = z.array(
  z.object({
    id: z.string(),
    downloads: z.number().default(0),
    gated: z.union([z.boolean(), z.string()]).default(false),
    tags: z.array(z.string()).default([]),
    siblings: z.array(z.object({ rfilename: z.string() })).default([]),
  }),
);
const filesSchema = z.array(z.object({ path: z.string(), size: z.number().default(0) }));
const configSchema = z.object({
  max_position_embeddings: z.number().optional(),
  text_config: z.object({ max_position_embeddings: z.number().optional() }).optional(),
});

/** A model of the registry before the app asked for its files. */
export interface CatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly vision: boolean;
  readonly downloads: number;
}

const readJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    credentials: "omit",
  });
  if (!response.ok) throw new Error(`„Hugging Face“: HTTP ${response.status}`);
  return response.json();
};

/**
 * The jobs need a chat template, and a gated model needs an account. Many entries carry the tag of
 * the library but hold only files of other formats.
 */
const isUsable = ({ gated, tags, siblings }: z.infer<typeof listingSchema>[number]): boolean =>
  !gated &&
  tags.includes("conversational") &&
  siblings.some(({ rfilename }) => rfilename.startsWith("onnx/"));

export const parseListing = (json: unknown, vision: boolean): CatalogEntry[] =>
  listingSchema
    .parse(json)
    .filter(isUsable)
    .map(({ id, downloads }) => ({ id, name: nameFromId(id), vision, downloads }));

const listTask = async ({ name, vision }: (typeof TASKS)[number]): Promise<CatalogEntry[]> => {
  const query = new URLSearchParams({
    filter: "transformers.js",
    pipeline_tag: name,
    sort: "downloads",
    limit: String(MAX_LISTED),
  });
  for (const field of ["downloads", "gated", "tags", "siblings"]) query.append("expand[]", field);
  return parseListing(await readJson(`${API}?${query}`), vision);
};

/** Every chat model that Transformers.js can load, the most used first. */
export const loadCatalog = async (): Promise<CatalogEntry[]> =>
  (await Promise.all(TASKS.map(listTask))).flat().toSorted((a, b) => b.downloads - a.downloads);

const readContext = async (id: string): Promise<number | null> => {
  try {
    const config = configSchema.parse(
      await readJson(`https://huggingface.co/${id}/resolve/main/config.json`),
    );
    return config.max_position_embeddings ?? config.text_config?.max_position_embeddings ?? null;
  } catch {
    return null;
  }
};

/** Null when the repository has no files that WebGPU can run. */
export const loadCatalogModel = async (
  { id, name, vision }: CatalogEntry,
  hasF16: boolean,
): Promise<LocalModel | null> => {
  const [files, contextTokens] = await Promise.all([
    readJson(`${API}/${id}/tree/main/onnx?limit=${MAX_LISTED}`),
    readContext(id),
  ]);
  const picked = pickFiles(filesSchema.parse(files), { vision, hasF16 });
  return (
    picked && {
      ...picked,
      id,
      name,
      runtime: "transformers",
      largestBufferBytes: null,
      vision,
      contextTokens,
      note: `leidėjas ${id.split("/")[0]}, nepatikrintas su šia programėle`,
    }
  );
};
