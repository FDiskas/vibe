import { z } from "zod";

/** The service worker deletes old caches with the prefix "vibe-", so this name has another one. */
const STORE = "openrouter-catalog-v1";

export interface StoredCopy<Value> {
  readonly savedAt: number;
  readonly value: Value;
}

const pathOf = (key: string): string => `/openrouter/${encodeURIComponent(key)}`;

/** A missing, damaged or unreadable copy is null, because the network can replace it. */
export const readCopy = async <Value>(
  key: string,
  schema: z.ZodType<Value>,
): Promise<StoredCopy<Value> | null> => {
  try {
    const stored = await (await caches.open(STORE)).match(pathOf(key));
    if (!stored) return null;
    const copySchema = z.object({ savedAt: z.number(), value: schema });
    return copySchema.safeParse(await stored.json()).data ?? null;
  } catch {
    return null;
  }
};

/** A full storage must not take away a list that did arrive. */
export const saveCopy = async (key: string, value: unknown): Promise<void> => {
  try {
    const store = await caches.open(STORE);
    await store.put(pathOf(key), Response.json({ savedAt: Date.now(), value }));
  } catch (error) {
    console.warn("The OpenRouter list was not saved for offline use.", error);
  }
};
