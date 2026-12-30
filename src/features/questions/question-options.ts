import { z } from "zod";
import { toPlainText } from "@/components/markdown/plain-text";
import type { Question } from "@/db/rows";
import { normalizeText, shortenText } from "@/lib/text";

const optionSchema = z.object({
  /** A few words that name the choice. */
  label: z.string(),
  /** One line about what the choice gains and costs. Empty when an older question does not tell. */
  tradeOff: z.string(),
  /** The self-contained decision that the choice saves. */
  decision: z.string(),
});
export type StoredOption = z.infer<typeof optionSchema>;

const storedSchema = z.object({
  options: z.array(optionSchema).min(1),
  /** The label of the recommended option. */
  recommended: z.string().nullable(),
  /** Why it is recommended, in one line. */
  why: z.string().nullable(),
});
export type StoredOptions = z.infer<typeof storedSchema>;

export interface QuestionOption extends StoredOption {
  readonly id: string;
  /** Why the option is recommended, or null when it is only an alternative. */
  readonly recommendation: string | null;
}

export interface QuestionChoices {
  /** The question without the options that stand on cards. */
  readonly body: string;
  readonly options: ReadonlyArray<QuestionOption>;
}

const BEST_FIT = "Geriausiai dera su jau priimtais sprendimais";
const FROM_DISCUSSION = "Pasiūlyta po aptarimo";
const LABEL_CHARS = 70;

export const parseStoredOptions = ({
  optionsJson,
}: Pick<Question, "optionsJson">): StoredOptions | null => {
  if (!optionsJson) return null;
  try {
    return storedSchema.safeParse(JSON.parse(optionsJson)).data ?? null;
  } catch {
    return null;
  }
};

const isSameText = (a: string, b: string): boolean => normalizeText(a) === normalizeText(b);

const LIST_ITEM = /^\s{0,3}(?:[-*+•]|\d{1,2}[.)]|[A-Fa-f][.)])\s+(.+)$/;
/** Splits "**Members only**: less spam" into the choice and what it costs. */
const LABEL_BREAK = /^(.{2,80}?)(?:\s+[–—-]\s+|:\s+|\s+\()(.+?)\)?$/;

const toOption = (line: string): StoredOption => {
  const text = toPlainText(line);
  const [, label, tradeOff] = LABEL_BREAK.exec(text) ?? [];
  return label && tradeOff
    ? { label: label.trim(), tradeOff: tradeOff.trim(), decision: text }
    : { label: text, tradeOff: "", decision: text };
};

/** Older questions name their options in the lines of a list. A single line is no choice. */
const optionsInProse = (body: string): { body: string; options: StoredOption[] } => {
  const lines = body.split("\n");
  const options = lines.flatMap((line) => {
    const [, item] = LIST_ITEM.exec(line) ?? [];
    return item ? [toOption(item)] : [];
  });
  if (options.length < 2) return { body, options: [] };
  const rest = lines.filter((line) => !LIST_ITEM.test(line)).join("\n");
  return { body: rest.replace(/\n{3,}/g, "\n\n").trim(), options };
};

const mentions = (text: string, label: string): boolean =>
  ` ${normalizeText(text)} `.includes(` ${normalizeText(label)} `);

type OptionSource = Pick<
  Question,
  "bodyMarkdown" | "optionsJson" | "suggestedDecisionMarkdown" | "suggestedCancelReason"
>;

/** The suggestion is the newest word of Amber, so it is the recommended card. */
const withSuggestion = (
  { options, recommended, why }: StoredOptions,
  suggestion: string,
  isFromProse: boolean,
): StoredOptions => {
  const same = options.find(({ decision }) => isSameText(decision, suggestion));
  if (same)
    return { options, recommended: same.label, why: same.label === recommended ? why : null };
  // An older suggestion only words one of the listed options as a decision.
  const named = isFromProse ? options.filter(({ label }) => mentions(suggestion, label)) : [];
  const [only] = named;
  if (only && named.length === 1)
    return {
      options: options.map((option) =>
        option === only ? { ...option, decision: suggestion } : option,
      ),
      recommended: only.label,
      why,
    };
  const added: StoredOption = {
    label: shortenText(toPlainText(suggestion), LABEL_CHARS),
    tradeOff: "",
    decision: suggestion,
  };
  return { options: [added, ...options], recommended: added.label, why: isFromProse ? why : null };
};

/** Everything that the user can pick for a question, for new questions and for old ones. */
export const choicesOf = (question: OptionSource): QuestionChoices => {
  const stored = parseStoredOptions(question);
  const prose = stored ? null : optionsInProse(question.bodyMarkdown);
  const base = stored ?? { options: prose?.options ?? [], recommended: null, why: null };
  const suggestion = question.suggestedDecisionMarkdown?.trim();
  const { options, recommended, why } = suggestion
    ? withSuggestion(base, suggestion, !stored)
    : base;
  const isAfterDiscussion = Boolean(stored && options.length > stored.options.length);
  return {
    body: prose?.body ?? question.bodyMarkdown,
    options: options.map((option, index) => ({
      ...option,
      id: `option-${index}`,
      recommendation:
        option.label === recommended
          ? why?.trim() || (isAfterDiscussion ? FROM_DISCUSSION : BEST_FIT)
          : null,
    })),
  };
};

export const recommendedOption = ({
  options,
}: Pick<QuestionChoices, "options">): QuestionOption | null =>
  options.find(({ recommendation }) => recommendation !== null) ?? null;

/** The option that holds the current decision, or null when the user wrote it. */
export const optionOfDecision = (
  { options }: Pick<QuestionChoices, "options">,
  decision: string | null,
): QuestionOption | null =>
  decision === null
    ? null
    : (options.find((option) => isSameText(option.decision, decision)) ?? null);

export const hasChoices = (question: OptionSource): boolean =>
  recommendedOption(choicesOf(question)) !== null;
