import { z } from "zod";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";

const healthSchema = z.object({
  /** The models that worked on this device, the newest first. */
  working: z.array(z.string()),
  failures: z.record(z.string(), z.object({ error: z.string(), at: z.string() })),
});

export type ModelHealth = z.infer<typeof healthSchema>;
export type ModelFailure = ModelHealth["failures"][string];

export const parseHealth = (text: string | null): ModelHealth => {
  try {
    return healthSchema.parse(JSON.parse(text ?? ""));
  } catch {
    return { working: [], failures: {} };
  }
};

export const readHealth = (): ModelHealth => parseHealth(readLocal(LOCAL_KEYS.localModelHealth));

const writeHealth = (health: ModelHealth): void =>
  writeLocal(LOCAL_KEYS.localModelHealth, JSON.stringify(health));

export const withoutFailure = ({ working, failures }: ModelHealth, id: string): ModelHealth => {
  const { [id]: _, ...others } = failures;
  return { working, failures: others };
};

export const markWorking = (id: string): void => {
  const health = readHealth();
  if (health.working[0] === id && !health.failures[id]) return;
  const { working, failures } = withoutFailure(health, id);
  writeHealth({ working: [id, ...working.filter((other) => other !== id)], failures });
};

export const markFailed = (id: string, error: string): void => {
  const { working, failures } = readHealth();
  writeHealth({
    working: working.filter((other) => other !== id),
    failures: { ...failures, [id]: { error, at: new Date().toISOString() } },
  });
};

/** Only a click of the user gives a failed model another chance. */
export const forgetFailure = (id: string): void => writeHealth(withoutFailure(readHealth(), id));
