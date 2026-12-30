import { z } from "zod";
import { LENGTHS } from "@/features/ai/answer-lengths";
import { normalizeText } from "@/lib/text";
import type { StoredOptions } from "./question-options";

/** The part of an answer that gives the choices of one question. */
export const optionFields = {
  options: z
    .array(
      z.object({
        label: z.string().describe(LENGTHS.optionLabel),
        tradeOff: z.string().describe(LENGTHS.optionTradeOff),
        decision: z.string().describe(LENGTHS.optionDecision),
      }),
    )
    .describe(
      "Two to four real options that exclude each other. The user can always write another.",
    ),
  recommended: z.string().describe("The label of the best option, copied exactly"),
  why: z.string().describe(LENGTHS.optionWhy),
};

export const OPTION_RULES =
  "Put the options only in the options field, never in the body. Recommend the option that fits this product and its decisions best, and be honest about what each option costs.";

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 4;

type AnsweredOptions = z.infer<z.ZodObject<typeof optionFields>>;

const usable = ({ options }: Pick<AnsweredOptions, "options">): AnsweredOptions["options"] => {
  const seen = new Set<string>();
  return options.filter(({ label, decision }) => {
    const key = normalizeText(label);
    if (!key || !decision.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const checkOptions = (answer: AnsweredOptions): string | null =>
  usable(answer).length < MIN_OPTIONS
    ? "Give two to four different options, each with a label, a trade-off and a decision."
    : null;

/** A label that the model copied badly must not leave the question without a recommendation. */
export const toStoredOptions = (answer: AnsweredOptions): StoredOptions => {
  const options = usable(answer)
    .slice(0, MAX_OPTIONS)
    .map(({ label, tradeOff, decision }) => ({
      label: label.trim(),
      tradeOff: tradeOff.trim(),
      decision: decision.trim(),
    }));
  const wanted = normalizeText(answer.recommended);
  const recommended =
    options.find(({ label }) => normalizeText(label) === wanted) ??
    options.find(({ label }) => wanted && normalizeText(label).startsWith(wanted)) ??
    options[0];
  return { options, recommended: recommended?.label ?? null, why: answer.why.trim() || null };
};
