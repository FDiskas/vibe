import type { IdeaId } from "@/db/schema";
import type { Attachment } from "@/db/rows";
import { nowIso } from "@/db/values";
import type { Db } from "@/db/evolu";
import { resolvedQuestions } from "@/features/ai/idea-context";
import { loadAttachmentBlob } from "@/features/attachments/attachment-store";
import { downloadBlob } from "@/lib/download";
import { toFileName } from "@/lib/text";
import { zipSync } from "fflate";
import { buildExport, uniqueFileNames, type ExportInput } from "./build-export";
import { cleanMetaText } from "./meta-text";

export const EXPORT_CONTENTS = ["task", "description", "decisions"] as const;
export type ExportContent = (typeof EXPORT_CONTENTS)[number];
export const CONTENT_TEXTS: Record<
  ExportContent,
  { readonly label: string; readonly detail: string }
> = {
  task: {
    label: "Įgyvendinimo užduotis",
    detail: "Aprašymas, technologijos ir žodynas. Tinka duoti DI agentui",
  },
  description: { label: "Tik aprašymas", detail: "Trumpiau, bet be technologijų ir žodyno" },
  decisions: { label: "Tik sprendimai", detail: "Klausimų ir atsakymų sąrašas, be bendro teksto" },
};

export const EXPORT_FORMATS = ["md", "txt", "zip"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const FORMAT_TEXTS: Record<
  ExportFormat,
  { readonly label: string; readonly detail: string }
> = {
  md: { label: "Markdown", detail: "Išlaiko antraštes ir sąrašus" },
  txt: { label: "Paprastas tekstas", detail: "Be žymėjimo, tinka laiškui" },
  zip: { label: "ZIP su vaizdais", detail: "Markdown failas ir visi idėjos vaizdai" },
};

const listDecisions = ({ idea, questions }: ExportInput): string => {
  const decisions = resolvedQuestions(questions).map(
    ({ title, decisionMarkdown }) => `## ${title}\n\n${(decisionMarkdown ?? "").trim()}`,
  );
  return `${[`# ${idea.title}`, ...decisions].join("\n\n")}\n`;
};

export const buildContent = (content: ExportContent, input: ExportInput): string => {
  switch (content) {
    case "task":
      return buildExport(input);
    case "description":
      return `# ${input.idea.title}\n\n${cleanMetaText(input.idea.descriptionMarkdown)}\n`;
    case "decisions":
      return listDecisions(input);
  }
};

/** Takes the marks away and keeps the lines, so that the text stays readable in a letter. */
export const withoutMarkdown = (markdown: string): string =>
  markdown
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\(([^)]*)\)/g, "$1 ($2)");

const zipExport = async (
  db: Db,
  markdown: string,
  images: ReadonlyArray<Attachment>,
): Promise<Blob> => {
  const names = uniqueFileNames(images.map(({ fileName }) => fileName));
  const files: Record<string, Uint8Array> = {
    "aprasymas.md": new TextEncoder().encode(markdown),
  };
  for (const [index, image] of images.entries()) {
    const blob = await loadAttachmentBlob(db, image);
    if (!blob) throw new Error(`„${image.fileName}“ dar atsiunčiamas iš kito įrenginio.`);
    files[`vaizdai/${names[index]}`] = new Uint8Array(await blob.arrayBuffer());
  }
  // The async version starts a worker from a blob address, which the security policy blocks.
  return new Blob([new Uint8Array(zipSync(files))], { type: "application/zip" });
};

const TEXT_TYPES = { md: "text/markdown", txt: "text/plain" } as const;

interface ExportFile {
  readonly title: string;
  readonly text: string;
  readonly format: ExportFormat;
  readonly images: ReadonlyArray<Attachment>;
}

export const downloadExport = async (
  db: Db,
  { title, text, format, images }: ExportFile,
): Promise<void> => {
  const blob =
    format === "zip"
      ? await zipExport(db, text, images)
      : new Blob([text], { type: TEXT_TYPES[format] });
  downloadBlob(blob, toFileName(title, format));
};

/** The time tells the wizard that the export step is finished. */
export const markExported = (db: Db, ideaId: IdeaId): void => {
  db.update("idea", { id: ideaId, exportedAt: nowIso() });
};
