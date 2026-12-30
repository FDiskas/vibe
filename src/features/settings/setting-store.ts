import { AUTOMATION_LEVELS } from "@/features/automation/level";
import { TRIGGERS } from "@/features/automation/triggers";
import { QUALITY_PRESETS } from "@/features/routing/quality";
import { TIERS } from "@/features/routing/route";
import { createIdFromString } from "@evolu/common";
import { useMemo } from "react";
import { z } from "zod";
import {
  defaultCapabilities,
  PROVIDER_IDS,
  type ModelCapabilities,
  type ProviderId,
} from "@/shared/providers";
import type { Db } from "@/db/evolu";
import { capabilitiesSchema, type AiCredential } from "@/features/ai/ai-request";
import { loadAllRows, useAllRows } from "@/db/queries";
import type { Credential, Setting } from "@/db/rows";
import { toFlag } from "@/db/values";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const ANSWER_LANGUAGES = { lt: "Lietuvių", en: "Anglų" } as const;
export type AnswerLanguage = keyof typeof ANSWER_LANGUAGES;

const DEFAULT_BATTERY_PERCENT = 50;

/** Every synced setting with the value used until the user picks one. */
const settingSchemas = {
  policy: z.record(z.string(), z.enum(TIERS)).catch({}),
  cheapModels: z.record(z.string(), z.string()).catch({}),
  triggers: z.record(z.string(), z.enum(TRIGGERS)).catch({}),
  /** How much Amber does by itself. Null until the user chooses. */
  automationLevel: z.enum(AUTOMATION_LEVELS).nullable().catch(null),
  /** The permission of earlier versions. A stored "no" stays valid until the user picks a level. */
  paidAutomation: z.boolean().nullable().catch(null),
  /** True after the one question about the budget, also when the user put it off. */
  isBudgetAsked: z.boolean().catch(false),
  /** Local work stops while the user is in another tab. */
  pausesWhenHidden: z.boolean().catch(true),
  quality: z.enum(QUALITY_PRESETS).nullable().catch(null),
  batteryThreshold: z.number().min(0).max(100).catch(DEFAULT_BATTERY_PERCENT),
  /** Euros for a month. Null until the user chooses. */
  budget: z.number().nonnegative().nullable().catch(null),
  rates: z
    .record(
      z.string(),
      z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]),
    )
    .catch({}),
  /** The rate that the user set. Null means the daily rate of the ECB. */
  exchangeRate: z
    .object({ eurPerUsd: z.number().positive(), date: z.string() })
    .nullable()
    .catch(null),
  theme: z.enum(THEMES).catch("system"),
  answerLanguage: z.enum(["lt", "en"]).catch("lt"),
  providerId: z.enum(PROVIDER_IDS).nullable().catch(null),
  modelId: z.string().catch(""),
  modelCapabilities: capabilitiesSchema.nullable().catch(null),
};

export type Settings = {
  readonly [K in keyof typeof settingSchemas]: z.infer<(typeof settingSchemas)[K]>;
};

const parseJson = (text: string | undefined): unknown => {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const readSettings = (rows: ReadonlyArray<Pick<Setting, "key" | "value">>): Settings => {
  const values = new Map(rows.map(({ key, value }) => [key, value]));
  return Object.fromEntries(
    Object.entries(settingSchemas).map(([key, schema]) => [
      key,
      schema.parse(parseJson(values.get(key)) ?? null),
    ]),
  ) as Settings;
};

/** The same key gives the same id on every device, so synced settings cannot duplicate. */
export const saveSettings = (db: Db, changes: Partial<Settings>): void => {
  for (const [key, value] of Object.entries(changes)) {
    db.upsert("setting", {
      id: createIdFromString<"Setting">(`setting:${key}`),
      key,
      value: JSON.stringify(value),
    });
  }
};

export const useSettings = (): Settings => {
  const rows = useAllRows("setting");
  return useMemo(() => readSettings(rows), [rows]);
};

export const useCredentials = (): Credential[] => useAllRows("credential");

export interface CredentialInput {
  readonly provider: ProviderId;
  readonly secret: string;
  readonly baseUrl: string | null;
  readonly authKind: "api-key" | "oauth";
}

export const saveCredential = (db: Db, input: CredentialInput): void => {
  db.upsert("credential", {
    id: createIdFromString<"Credential">(`credential:${input.provider}`),
    ...input,
    isDeleted: toFlag(false),
  });
};

export const deleteCredential = (db: Db, { id }: Pick<Credential, "id">): void => {
  db.update("credential", { id, secret: "", isDeleted: toFlag(true) });
};

export interface AiSetup {
  readonly credential: AiCredential;
  readonly model: string;
  readonly capabilities: ModelCapabilities;
  readonly language: AnswerLanguage;
}

/** Returns null when AI cannot run yet, for example without a key. */
export const resolveAiSetup = (
  settings: Settings,
  credentials: ReadonlyArray<Credential>,
): AiSetup | null => {
  const { providerId: provider, modelId: model, modelCapabilities, answerLanguage } = settings;
  const stored = credentials.find((credential) => credential.provider === provider);
  if (provider === null || !stored || !model) return null;
  return {
    credential: { provider, secret: stored.secret ?? "", baseUrl: stored.baseUrl },
    model,
    capabilities: modelCapabilities ?? defaultCapabilities(provider, model),
    language: answerLanguage,
  };
};

export const useAiSetup = (): AiSetup | null => {
  const settings = useSettings();
  const credentials = useCredentials();
  return useMemo(() => resolveAiSetup(settings, credentials), [settings, credentials]);
};

export const loadAiSetup = async (db: Db): Promise<AiSetup | null> => {
  const [settings, credentials] = await Promise.all([
    loadAllRows(db, "setting"),
    loadAllRows(db, "credential"),
  ]);
  return resolveAiSetup(readSettings(settings), credentials);
};
