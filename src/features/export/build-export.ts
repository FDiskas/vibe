import type { Attachment, Conflict, GlossaryTerm, Idea } from "@/db/rows";
import { cleanMetaText, findContextPhrases } from "./meta-text";

export interface ExportInput {
  readonly idea: Pick<
    Idea,
    "title" | "descriptionMarkdown" | "acceptedPromptMarkdown" | "acceptedPromptStale"
  >;
  readonly glossary: ReadonlyArray<Pick<GlossaryTerm, "term" | "definitionMarkdown">>;
  readonly images: ReadonlyArray<Pick<Attachment, "fileName">>;
}

/** A stale corrected text must never reach the file, so the current description replaces it. */
const currentDescription = ({ idea }: ExportInput): string =>
  idea.acceptedPromptMarkdown && !idea.acceptedPromptStale
    ? idea.acceptedPromptMarkdown
    : idea.descriptionMarkdown;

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
    cleanMetaText(currentDescription(input)),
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

export type ExportWarning =
  | {
      readonly kind: "conflict";
      readonly statementA: string;
      readonly statementB: string;
    }
  | { readonly kind: "context-phrase"; readonly phrase: string }
  | { readonly kind: "stale-prompt" };

export const findExportWarnings = (
  { idea }: Pick<ExportInput, "idea">,
  markdown: string,
  conflicts: ReadonlyArray<Pick<Conflict, "statementA" | "statementB" | "status">>,
): ExportWarning[] => [
  ...(idea.acceptedPromptMarkdown && idea.acceptedPromptStale
    ? [{ kind: "stale-prompt" } as const]
    : []),
  ...conflicts
    .filter(({ status }) => status === "open")
    .map(({ statementA, statementB }) => ({ kind: "conflict", statementA, statementB }) as const),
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
  }
};

export const appendWarnings = (markdown: string, warnings: ReadonlyArray<ExportWarning>): string =>
  warnings.length === 0
    ? markdown
    : `${markdown}\n${listSection("Įspėjimai", warnings.map(describeWarning)).join("")}\n`;
