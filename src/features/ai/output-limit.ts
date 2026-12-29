import type { CompletionRequest } from "./ai-request";
import type { Tokens } from "@/features/costs/prices";

// Nemotron's reasoning and visible JSON share max_tokens. Other OpenRouter
// models can require reasoning and reject requests that switch it off.
export function nemotronReasoning({
  credential,
  model,
  maxTokens = 1024,
  withoutReasoning,
}: CompletionRequest) {
  if (
    credential.provider !== "openrouter" ||
    !/^nvidia\/nemotron-3\.5-super-vl(?::.*)?$/i.test(model)
  )
    return undefined;
  if (withoutReasoning || maxTokens < 768) return { enabled: false };
  return { max_tokens: Math.min(1024, Math.floor(maxTokens / 3)) };
}

export class OutputLimitError extends Error {
  override readonly name = "OutputLimitError";
  constructor(
    readonly reason: string,
    readonly canRetry: boolean,
  ) {
    super(reason + ". Pasirinkite kitą modelį arba sutrumpinkite užklausą.");
  }
}

interface Answer {
  text: string;
  usage?: Tokens | undefined;
  truncated?: boolean | undefined;
}

// Check after recording usage so even an empty or cut-off reply is accounted for.
export function checkOutputLimit(request: CompletionRequest, answer: Answer, nextModel?: string) {
  const { text, usage, truncated } = answer;
  const thinkingOnly = !text.trim() && !!usage?.reasoning && usage.reasoning >= usage.output;
  if (!thinkingOnly && !truncated) return;

  const canReduce =
    !!nemotronReasoning(request)?.max_tokens &&
    (thinkingOnly || !!usage?.reasoning || !text.trim());
  const canSwitch = !!nextModel && nextModel !== request.model;
  throw new OutputLimitError(
    thinkingOnly
      ? "Modelis visus išvesties žetonus skyrė mąstymui ir nepateikė atsakymo"
      : "Modelis pasiekė išvesties žetonų ribą ir nebaigė atsakymo",
    canReduce || canSwitch,
  );
}
