import type { CompletionRequest } from "./ai-request";
import type { Tokens } from "@/features/costs/prices";

export class OutputLimitError extends Error {
  override readonly name = "OutputLimitError";
  constructor(
    readonly reason: string,
    /** True when the same model can do better without its reasoning. */
    readonly canRepeat: boolean,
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
export function checkOutputLimit(request: CompletionRequest, answer: Answer) {
  const { text, usage, truncated } = answer;
  const thinkingOnly = !text.trim() && !!usage?.reasoning && usage.reasoning >= usage.output;
  if (!thinkingOnly && !truncated) return;

  const canReduce =
    request.thinkingBudget > 0 && (thinkingOnly || !!usage?.reasoning || !text.trim());
  throw new OutputLimitError(
    thinkingOnly
      ? "Modelis visus išvesties žetonus skyrė mąstymui ir nepateikė atsakymo"
      : "Modelis pasiekė išvesties žetonų ribą ir nebaigė atsakymo",
    canReduce,
  );
}
