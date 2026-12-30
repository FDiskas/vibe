import type { Attachment, Conflict, GlossaryTerm, Idea } from "@/db/rows";
import type { ConsistencyState } from "@/features/consistency/consistency-freshness";
import {
  withTechnologySection,
  type TechnologyQuestion,
} from "@/features/technology/technology-decisions";
import { cleanMetaText, findContextPhrases } from "./meta-text";

export interface ExportInput {
  readonly idea: Pick<
    Idea,
    "title" | "descriptionMarkdown" | "acceptedPromptMarkdown" | "acceptedPromptStale"
  >;
  readonly questions: ReadonlyArray<TechnologyQuestion>;
  readonly glossary: ReadonlyArray<Pick<GlossaryTerm, "term" | "definitionMarkdown">>;
  readonly images: ReadonlyArray<Pick<Attachment, "fileName">>;
}

/** A stale corrected text must never reach the file, so the current description replaces it. */
const freshAcceptedText = ({ idea }: Pick<ExportInput, "idea">): string | null =>
  idea.acceptedPromptStale ? null : idea.acceptedPromptMarkdown || null;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

const listSection = (title: string, items: ReadonlyArray<string>): string[] =>
  items.length > 0 ? [`## ${title}\n\n${items.map((item) => `- ${item}`).join("\n")}`] : [];

/** Gives equal file names a number, so the list and the zip name every image once. */
export const uniqueFileNames = (names: ReadonlyArray<string>): string[] => {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let candidate = name;
    for (let copy = 2; used.has(candidate); copy += 1) candidate = `${stem}-${copy}${extension}`;
    used.add(candidate);
    return candidate;
  });
};

export const buildExport = (input: ExportInput): string =>
  [
    `# ${oneLine(input.idea.title)}`,
    withTechnologySection(
      cleanMetaText(freshAcceptedText(input) ?? input.idea.descriptionMarkdown),
      input.questions,
    ),
    ...listSection(
      "Nuorodiniai vaizdai",
      uniqueFileNames(input.images.map(({ fileName }) => fileName)),
    ),
    ...listSection(
      "Žodynas",
      input.glossary.map(
        ({ term, definitionMarkdown }) => `**${oneLine(term)}** – ${oneLine(definitionMarkdown)}`,
      ),
    ),
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");

/** The analysis waits for the user, or it is older than a decision. */
export type AnalysisDoubt = "unreviewed" | "outdated";

export type ExportWarning =
  | {
      readonly kind: "conflict";
      readonly statementA: string;
      readonly statementB: string;
    }
  | { readonly kind: "context-phrase"; readonly phrase: string }
  | { readonly kind: "stale-prompt" }
  | { readonly kind: "unconfirmed-description" }
  | { readonly kind: "no-technology" }
  | { readonly kind: "analysis"; readonly state: AnalysisDoubt }
  | { readonly kind: "open-questions"; readonly count: number }
  | { readonly kind: "unchecked-conflicts"; readonly state: Exclude<ConsistencyState, "fresh"> };

export interface ExportReadiness {
  readonly idea: ExportInput["idea"];
  /** The text that goes to the file. */
  readonly markdown: string;
  readonly conflicts: ReadonlyArray<Pick<Conflict, "statementA" | "statementB" | "status">>;
  readonly openQuestions: number;
  readonly isPreciseConfirmed: boolean;
  readonly isTechnologyChosen: boolean;
  readonly consistency: ConsistencyState;
  readonly analysisDoubt?: AnalysisDoubt | null;
}

/** Tells what the user may want to finish first. A warning never blocks the export. */
export const findExportWarnings = ({
  idea,
  markdown,
  conflicts,
  openQuestions,
  isPreciseConfirmed,
  isTechnologyChosen,
  consistency,
  analysisDoubt = null,
}: ExportReadiness): ExportWarning[] => [
  ...(isPreciseConfirmed || freshAcceptedText({ idea }) !== null
    ? []
    : [{ kind: "unconfirmed-description" } as const]),
  ...(analysisDoubt ? [{ kind: "analysis", state: analysisDoubt } as const] : []),
  ...(isTechnologyChosen ? [] : [{ kind: "no-technology" } as const]),
  ...(openQuestions > 0 ? [{ kind: "open-questions", count: openQuestions } as const] : []),
  ...(idea.acceptedPromptMarkdown && idea.acceptedPromptStale
    ? [{ kind: "stale-prompt" } as const]
    : []),
  ...conflicts
    .filter(({ status }) => status === "open")
    .map(({ statementA, statementB }) => ({ kind: "conflict", statementA, statementB }) as const),
  ...(consistency === "fresh"
    ? []
    : [{ kind: "unchecked-conflicts", state: consistency } as const]),
  ...findContextPhrases(markdown).map((phrase) => ({ kind: "context-phrase", phrase }) as const),
];

export const describeWarning = (warning: ExportWarning): string => {
  switch (warning.kind) {
    case "conflict":
      return `Neišspręstas prieštaravimas: „${warning.statementA}“ ir „${warning.statementB}“`;
    case "context-phrase":
      return `Be diskusijos neaiški formuluotė: „${warning.phrase}“`;
    case "stale-prompt":
      return "Pataisytas tekstas paseno, todėl naudojamas dabartinis aprašymas";
    case "unconfirmed-description":
      return "Tikslus aprašymas dar nepatvirtintas";
    case "no-technology":
      return "Technologijos nepasirinktos";
    case "analysis":
      return warning.state === "unreviewed"
        ? "Analizės išvados dar neperžiūrėtos"
        : "Sprendimai keitėsi po paskutinės analizės";
    case "open-questions":
      return `Yra neišspręstų klausimų: ${warning.count}`;
    case "unchecked-conflicts":
      return warning.state === "unchecked"
        ? "Prieštaravimai dar netikrinti"
        : "Sprendimai keitėsi po paskutinės prieštaravimų patikros";
  }
};

export const appendWarnings = (markdown: string, warnings: ReadonlyArray<ExportWarning>): string =>
  warnings.length === 0
    ? markdown
    : `${markdown}\n${listSection("Įspėjimai", warnings.map(describeWarning)).join("")}\n`;
