import type { JobLogId } from "@/db/schema";
import { charge, rateKey } from "@/features/costs/prices";
import type { Call } from "@/features/costs/ledger";
import type { AttemptData } from "@/features/debug-log/entry";
import { redact } from "@/features/debug-log/redact";
import {
  JobCancelledError,
  JobInterruptedError,
  JobRequestError,
} from "@/features/jobs/job-errors";
import { runWorker } from "@/features/local/runtime";
import type { Tier } from "@/features/routing/policy";
import type { AiSetup, Settings } from "@/features/settings/setting-store";
import { defaultCapabilities } from "@/shared/providers";
import type { CompletionRequest } from "./ai-request";
import { askProvider } from "./ask-provider";
import { askInBackground } from "./background/ask-in-background";
import { measure } from "./background/ai-worker";
import { checkOutputLimit } from "./output-limit";
import { reportedUsage } from "./providers/usage";

export function capabilitiesFor(setup: AiSetup, tier: Tier, model: string) {
  const { provider } = setup.credential;
  if (tier === "local") return { webSearch: false, structuredOutput: false, vision: true };
  if (model === setup.model || provider === "custom") return setup.capabilities;
  const capabilities = defaultCapabilities(provider, model);
  return provider === "openrouter" ? { ...capabilities, vision: true } : capabilities;
}

interface Options {
  tier: Tier;
  rates: Settings["rates"];
  signal: AbortSignal;
  jobId?: JobLogId;
  reason?: string;
  nextModel?: string;
  sentences?: readonly string[] | undefined;
}

function errorUsage(provider: AiSetup["credential"]["provider"], raw: string) {
  try {
    const body = JSON.parse(raw);
    return reportedUsage(provider, body?.usage ?? body?.usageMetadata);
  } catch {
    return undefined;
  }
}

// Exactly one attempt, without routing, caching, validation or idea mutations.
export async function executeCall(
  request: CompletionRequest,
  { tier, rates, signal, jobId, reason, nextModel, sentences }: Options,
): Promise<AttemptData & { error?: Error }> {
  const {
    model,
    credential: { provider, secret },
  } = request;
  const local = tier === "local";
  const start = Date.now();
  const call: Call = {
    at: new Date(start).toISOString(),
    model,
    tier,
    provider: local ? "local" : provider,
    cost: local ? 0 : null,
    version: local ? "local" : "unknown",
    ms: 0,
    ...(reason && { reason }),
  };
  const data: AttemptData = { id: crypto.randomUUID(), call, response: "", rawResponse: "" };
  let measured = false;
  try {
    if (local) {
      data.response = await runWorker(model, signal, {
        system: request.system,
        user: request.user,
        images: [...request.images],
        maxTokens: request.maxTokens ?? 1024,
        sentences,
      });
      data.rawResponse = data.response;
    } else {
      const result = jobId
        ? await askInBackground(jobId, request, signal)
        : await measure(askProvider, request, signal);
      if (result.kind === "lost") throw new JobInterruptedError();
      if (result.kind === "cancelled") throw new JobCancelledError();
      data.id = result.id ?? data.id;
      call.at = result.at ?? call.at;
      call.ms = result.responseMs;
      measured = true;
      data.rawResponse = result.rawResponse ?? "";
      call.usage = result.kind === "answer" ? result.usage : errorUsage(provider, data.rawResponse);
      Object.assign(
        call,
        charge(provider, model, call.at.slice(0, 10), call.usage, rates[rateKey(provider, model)]),
      );
      if (result.kind === "error") throw new JobRequestError(result);
      call.model = redact(result.model ?? model, [secret]);
      data.response = result.text;
      checkOutputLimit(request, result, nextModel);
    }
    signal.throwIfAborted();
    return data;
  } catch (error) {
    return { ...data, error: error instanceof Error ? error : new Error(String(error)) };
  } finally {
    if (!measured) call.ms = Date.now() - start;
  }
}
