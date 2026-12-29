import type { JobLogId, IdeaId } from "@/db/schema";
import { capabilitiesFor, executeCall } from "@/features/ai/execute-call";
import { makeEntry } from "@/features/debug-log/entry";
import { record } from "@/features/debug-log/store";
import { runAiTask, toRequest } from "@/features/ai/run-ai-task";
import type { Call } from "@/features/costs/ledger";
import { defaults, type Route } from "@/features/routing/policy";
import type { AiSetup, Settings } from "@/features/settings/setting-store";
import { hashText } from "@/lib/hash";
import type { JobKind } from "@/shared/statuses";
import type { JobContext } from "./job-runner";

export interface JobUsage {
  contextChars: number;
  outputChars: number;
  responseMs: number | null;
  calls: Call[];
}
interface Options {
  jobId: JobLogId;
  ideaId: IdeaId;
  ideaTitle: string;
  owner: string;
  secrets: string[];
  kind: JobKind;
  setup: AiSetup;
  route: Route;
  rates: Settings["rates"];
  signal: AbortSignal;
  onUsage: (usage: JobUsage) => void;
}
const results = "ai-results-v1";
export const createJobAsk = ({
  jobId,
  ideaId,
  ideaTitle,
  owner,
  secrets,
  kind,
  setup,
  route,
  rates,
  signal,
  onUsage,
}: Options): JobContext["ask"] => {
  const usage: JobUsage = { contextChars: 0, outputChars: 0, responseMs: null, calls: [] };
  return (task) =>
    runAiTask(
      task,
      route.tier,
      async (attempt) => {
        const { tier, reason, correction, withoutReasoning } = attempt;
        const model = route.models[tier];
        const local = tier === "local";
        const provider = setup.credential.provider;
        if (!local && (!route.provider || !model || route.provider !== provider))
          throw new Error("Šiai pakopai reikia DI tiekėjo. Patikrinkite nustatymus.");
        const capabilities = capabilitiesFor(setup, tier, model);
        const maxTokens = defaults[kind][1];
        const request = {
          ...toRequest(task, { ...setup, model, language: route.language, capabilities }),
          maxTokens,
          ...(withoutReasoning && { withoutReasoning }),
        };
        request.user += correction;
        if (task.images?.length && !capabilities.vision)
          throw new Error("Pasirinktas modelis nepalaiko vaizdų.");
        if (
          local &&
          !task.sentences &&
          (request.user.length + request.system.length > 16000 || maxTokens >= 8192)
        )
          throw new Error("LOCAL_CONTEXT");
        const key =
          "/result/" +
          (await hashText(
            JSON.stringify({
              ideaId,
              ...request,
              credential: local ? null : [provider, setup.credential.baseUrl],
            }),
          ));
        const cache = await caches.open(results);
        const cached = await cache.match(key);
        signal.throwIfAborted();
        const at = new Date().toISOString();
        const base = {
          at,
          tier,
          provider: local ? "local" : provider,
          model,
          reason,
          ms: 0,
          cost: 0,
        };
        if (cached && cached.headers.get("job") !== jobId) {
          usage.calls.push({ ...base, version: "cache", hit: true });
          onUsage(usage);
          return { text: await cached.text() };
        }
        usage.contextChars += request.system.length + request.user.length;
        const result = await executeCall(request, {
          jobId,
          tier,
          reason,
          rates,
          signal,
          nextModel: route.models.main,
          sentences: task.sentences,
        });
        attempt.finish = (outcome) =>
          record(
            owner,
            makeEntry(
              { ideaId, ideaTitle, jobKind: kind },
              request,
              result,
              outcome,
              secrets,
              task.sentences,
            ),
          );
        const { call, response: text } = result;
        usage.calls.push(call);
        usage.outputChars += text.length;
        usage.responseMs = (usage.responseMs ?? 0) + call.ms;
        onUsage(usage);
        if (result.error) throw result.error;
        return {
          text,
          save: async () => {
            await cache
              .put(key, new Response(text, { headers: { job: jobId } }))
              .catch(() => undefined);
            signal.throwIfAborted();
          },
        };
      },
      route.reasons.join(" · "),
    );
};
