import { z } from "zod";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";
import { embeddingModel, findCurated } from "./curated-models";
import { nameFromId, type LocalModel } from "./local-model";

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  runtime: z.enum(["transformers", "webllm"]),
  dtype: z.enum(["q4f16", "q4", "fp16", "fp32"]).optional(),
  downloadBytes: z.number(),
  memoryBytes: z.number(),
  largestBufferBytes: z.number().nullable(),
  vision: z.boolean(),
  contextTokens: z.number().nullable(),
  note: z.string(),
});

/** The models outside the verified list that this device picked, so they also work offline. */
export const readKnownModels = (): ReadonlyArray<LocalModel> => {
  try {
    const stored: unknown = JSON.parse(readLocal(LOCAL_KEYS.knownLocalModels) ?? "[]");
    return z.array(modelSchema).parse(stored) as LocalModel[];
  } catch {
    return [];
  }
};

export const rememberModel = (model: LocalModel): void => {
  if (findCurated(model.id)) return;
  const others = readKnownModels().filter(({ id }) => id !== model.id);
  writeLocal(LOCAL_KEYS.knownLocalModels, JSON.stringify([...others, model]));
};

export const findModel = (id: string): LocalModel | undefined =>
  findCurated(id) ?? readKnownModels().find((model) => model.id === id);

/** Also names a model that only another device knows. */
export const nameLocalModel = (id: string): string => findModel(id)?.name ?? nameFromId(id);

/** A model that this version of the app does not know can still be deleted. */
export const describeStored = (id: string): LocalModel =>
  findModel(id) ?? {
    ...embeddingModel,
    id,
    name: nameLocalModel(id),
  };
