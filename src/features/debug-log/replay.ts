import { z } from "zod";
import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import { nowIso, toNumber } from "@/db/values";
import type { CompletionRequest } from "@/features/ai/ai-request";
import { capabilitiesFor, executeCall, localCapabilities } from "@/features/ai/execute-call";
import { extractJson } from "@/features/ai/extract-json";
import { withSchemaOnce } from "@/features/ai/schema-prompt";
import { restoreImages } from "@/features/attachments/ai-images";
import { planPrice, type PlannedPrice } from "@/features/costs/estimate";
import { loadPricing } from "@/features/costs/pricing";
import { installedBytes } from "@/features/local/installs";
import { withLocalModelLock } from "@/features/local/runtime";
import { loadActiveModelId } from "@/features/local/use-local-model";
import { CONNECTION_TEST_LIMITS, JOB_LIMITS } from "@/features/routing/job-limits";
import { localModelFor, modelsFor } from "@/features/routing/policy";
import type { Route, Tier } from "@/features/routing/route";
import { readSettings, resolveAiSetup } from "@/features/settings/setting-store";
import { getDeviceId } from "@/lib/device";
import { JOB_STUCK_AFTER_MS } from "@/shared/limits";
import { makeEntry, type DebugEntry, type Outcome } from "./entry";
import { record } from "./store";

function validate(entry: DebugEntry, response: string, error?: Error): Outcome {
  if (error) return { status: "failed", error: error.message, validation: "not-checked" };
  if (entry.jobKind === "connection-test" || !entry.prompt.output) {
    return response.trim()
      ? { status: "success", validation: "not-checked" }
      : { status: "failed", validation: "invalid", error: "Tuščias atsakymas." };
  }
  const value = extractJson(response);
  if (value === undefined)
    return { status: "failed", validation: "invalid", error: "Netinkamas JSON." };
  try {
    const { schema } = entry.prompt.output;
    // The router tolerates a missing confidence field. Never run the idea's handler.
    const check = z
      .fromJSONSchema({
        ...schema,
        ...(Array.isArray(schema.required) && {
          required: schema.required.filter((field) => field !== "confidence"),
        }),
      })
      .safeParse(value);
    return check.success
      ? { status: "success", validation: "valid" }
      : { status: "failed", validation: "invalid", error: z.prettifyError(check.error) };
  } catch {
    return { status: "success", validation: "not-checked" };
  }
}

/** An entry of an older version has no thinking budget, and its cap covered thoughts too. */
const limitsOf = ({
  jobKind,
  prompt: { maxTokens, thinkingBudget },
}: DebugEntry): Pick<CompletionRequest, "maxTokens" | "thinkingBudget"> => {
  if (maxTokens !== undefined && thinkingBudget !== undefined) return { maxTokens, thinkingBudget };
  const limits = jobKind === "connection-test" ? CONNECTION_TEST_LIMITS : JOB_LIMITS[jobKind];
  return { maxTokens: limits.answer, thinkingBudget: limits.thinking };
};

const FALLBACK_USAGE = { input: 1500, cached: 0, output: 600 };

/** What a replay with an API tier would use and cost. The user confirms it before the request. */
export async function planReplay(
  db: Db,
  { usage }: DebugEntry,
  tier: Exclude<Tier, "local">,
): Promise<Pick<Route, "tier" | "models"> & PlannedPrice> {
  const settings = readSettings(await loadAllRows(db, "setting"));
  const { providerId: provider } = settings;
  const models = modelsFor(settings, null);
  if (!provider) return { tier, models, estimate: null };
  const { input, cached, output } = usage ?? FALLBACK_USAGE;
  const call = { provider, model: models[tier], at: nowIso(), usage: { input, cached, output } };
  return { tier, models, ...planPrice(call, await loadPricing(db)) };
}

export async function replay(db: Db, original: DebugEntry, tier: Tier) {
  const settings = readSettings(await loadAllRows(db, "setting"));
  const credentials = await loadAllRows(db, "credential");
  const api = resolveAiSetup(settings, credentials);
  const local = tier === "local";
  if (!local && !api) throw new Error("Nustatykite DI tiekėją.");
  const device = local ? await loadActiveModelId() : null;
  const deviceModel =
    original.jobKind === "connection-test" ? device : localModelFor(original.jobKind, device);
  const model = modelsFor(settings, deviceModel)[tier];
  if (!model) throw new Error("Šiame įrenginyje modelis neprieinamas.");
  if (local && !(await installedBytes(model)))
    throw new Error("Pirmiausia atsisiųskite modelį išplėstiniuose nustatymuose.");

  const { images, sentences, ...prompt } = original.prompt;
  const capabilities = api ? capabilitiesFor(api, tier, model) : localCapabilities(model);
  if (images.length && (!capabilities.vision || !original.ideaId))
    throw new Error("Šiam modeliui negalima perduoti vaizdų.");
  const request: CompletionRequest = {
    ...limitsOf(original),
    system: withSchemaOnce(prompt.system, { output: prompt.output, capabilities }),
    user: prompt.user,
    output: prompt.output,
    model,
    capabilities,
    credential: api?.credential ?? { provider: "custom", secret: "", baseUrl: null },
    images:
      images.length && original.ideaId ? await restoreImages(db, original.ideaId, images) : [],
    webSearch: prompt.webSearch && capabilities.webSearch,
  };
  const signal = AbortSignal.timeout(JOB_STUCK_AFTER_MS);
  const pricing = await loadPricing(db);
  const send = () => executeCall(request, { tier, pricing, signal, sentences });
  const result = await (local ? withLocalModelLock(signal, send) : send());
  const outcome = validate(original, result.response, result.error);
  const entry = makeEntry(
    original,
    request,
    result,
    outcome,
    credentials.map((c) => c.secret),
    sentences,
    original.id,
  );

  // Only ordinary billing metadata crosses into Evolu. A finished row of its
  // own kind cannot restart, satisfy a consistency check or apply an answer.
  const { call } = result;
  db.insert("jobLog", {
    ideaId: original.ideaId,
    jobKind: "replay",
    deviceId: getDeviceId(),
    status: outcome.status === "success" ? "done" : "failed",
    attempt: toNumber(1),
    queuedAt: call.at,
    startedAt: call.at,
    finishedAt: nowIso(),
    durationMs: toNumber(call.ms),
    responseMs: toNumber(call.ms),
    contextChars: toNumber(request.system.length + request.user.length),
    outputChars: toNumber(result.response.length),
    callsJson: JSON.stringify([{ ...call, model: entry.model }]),
  });
  await record(db.appOwner.id, entry);
  return entry;
}
