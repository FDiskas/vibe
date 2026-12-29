import type { IdeaId } from "@/db/schema";
import type { AiImage, CompletionRequest } from "@/features/ai/ai-request";
import type { Call } from "@/features/costs/ledger";
import type { JobKind } from "@/shared/statuses";
import { redact } from "./redact";

export interface Context {
  ideaId: IdeaId | null;
  ideaTitle: string;
  jobKind: JobKind | "connection-test";
  /** True when an event started the job, and not a click. */
  automatic?: boolean;
}

export interface Outcome {
  status: "success" | "failed" | "repeated";
  validation: "valid" | "invalid" | "not-checked";
  error?: string;
  /** What a next attempt has to correct. */
  nextReason?: string;
}

export interface DebugEntry extends Context, Outcome {
  id: string;
  at: string;
  tier: Call["tier"];
  provider: string;
  model: string;
  requestedModel: string;
  prompt: Pick<
    CompletionRequest,
    "system" | "user" | "webSearch" | "output" | "maxTokens" | "withoutReasoning"
  > & {
    images: Omit<AiImage, "base64">[];
    sentences?: readonly string[] | undefined;
  };
  response: string;
  rawResponse: string;
  usage: Call["usage"] | null;
  cost: number | null;
  durationMs: number;
  routeReason?: string;
  replayOf?: string;
}

/** Entries of the time when a job changed its tier by itself. */
interface EscalatedEntry extends Omit<DebugEntry, "status"> {
  status: "escalated";
  escalationReason?: string;
}

export const upgradeEntry = (stored: DebugEntry | EscalatedEntry): DebugEntry => {
  if (stored.status !== "escalated") return stored;
  const { escalationReason, ...entry } = stored;
  return {
    ...entry,
    status: "repeated",
    ...(escalationReason && { nextReason: escalationReason }),
  };
};

export interface AttemptData {
  id: string;
  call: Call;
  response: string;
  rawResponse: string;
}

export function makeEntry(
  context: Context,
  request: CompletionRequest,
  data: AttemptData,
  outcome: Outcome,
  secrets: readonly string[],
  sentences?: readonly string[],
  replayOf?: string,
): DebugEntry {
  const { system, user, images, webSearch, output, maxTokens, withoutReasoning } = request;
  const { call, id, response, rawResponse } = data;
  // Explicit allowlist. Neither the credential nor image bytes may enter the record.
  const entry: DebugEntry = {
    id,
    ideaId: context.ideaId,
    ideaTitle: context.ideaTitle,
    jobKind: context.jobKind,
    ...(context.automatic && { automatic: true }),
    at: call.at,
    tier: call.tier,
    provider: call.provider,
    model: call.model,
    requestedModel: request.model,
    prompt: {
      system,
      user,
      webSearch,
      output,
      sentences,
      ...(maxTokens !== undefined && { maxTokens }),
      ...(withoutReasoning && { withoutReasoning }),
      images: images.map(({ attachmentId, byteSize, mimeType, sha256 }) => ({
        attachmentId,
        byteSize,
        mimeType,
        sha256,
      })),
    },
    response,
    rawResponse,
    usage: call.usage ?? null,
    cost: call.cost,
    durationMs: call.ms,
    ...outcome,
    ...(call.reason && { routeReason: call.reason }),
    ...(replayOf && { replayOf }),
  };
  const keys = [...new Set([request.credential.secret, ...secrets])];
  return JSON.parse(
    JSON.stringify(entry, (_, value) => (typeof value === "string" ? redact(value, keys) : value)),
  );
}
