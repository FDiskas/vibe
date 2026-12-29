import type { StandardSchemaV1 } from "@evolu/common";
import type { LegacyIdeaStatus } from "@/shared/statuses";
import { fromStoredIdea, type StoredIdeaState } from "./idea-status";
import type { AppSchema, TableName } from "./schema";

type ColumnValue<T extends TableName, K extends keyof AppSchema[T]> =
  AppSchema[T][K] extends StandardSchemaV1<never, infer Output>
    ? Output
    : AppSchema[T][K] extends { readonly Output: infer Output }
      ? Output
      : AppSchema[T][K] extends {
            readonly "~standard": {
              readonly types?: { readonly output: infer Output } | undefined;
            };
          }
        ? Output
        : never;

/** A row whose required columns are present. Evolu itself types every column as nullable. */
export type RowOf<T extends TableName> = {
  readonly [K in keyof AppSchema[T]]: T extends "idea"
    ? Exclude<ColumnValue<T, K>, LegacyIdeaStatus>
    : ColumnValue<T, K>;
} & {
  readonly createdAt: string;
  readonly updatedAt: string | null;
};

const requiredColumns: {
  readonly [T in TableName]: ReadonlyArray<keyof AppSchema[T] & string>;
} = {
  idea: ["title", "descriptionMarkdown", "status", "position"],
  question: ["ideaId", "title", "bodyMarkdown", "status", "position"],
  comment: ["questionId", "author", "bodyMarkdown"],
  ideaComment: ["ideaId", "author", "bodyMarkdown"],
  glossaryTerm: ["ideaId", "term", "definitionMarkdown", "source"],
  conflict: ["ideaId", "statementA", "statementB", "sourceA", "sourceB", "status"],
  verificationItem: [
    "ideaId",
    "title",
    "detailMarkdown",
    "fixPromptMarkdown",
    "status",
    "position",
  ],
  proposal: ["ideaId", "kind", "bodyMarkdown", "status"],
  analysisReport: ["ideaId", "reportMarkdown", "webSearchEnabled"],
  technologyItem: [
    "ideaId",
    "area",
    "choice",
    "reason",
    "alternativesMarkdown",
    "status",
    "position",
  ],
  attachment: ["ideaId", "ownerKind", "attachedToId", "fileName", "mimeType", "byteSize", "sha256"],
  attachmentChunk: ["attachmentId", "index", "dataBase64"],
  jobLog: ["deviceId", "jobKind", "attempt", "status", "queuedAt"],
  setting: ["key", "value"],
  priceSnapshot: ["model", "since", "quoteJson"],
  credential: ["provider", "secret", "authKind"],
};

interface RawRow {
  readonly createdAt: string;
  readonly importedCreatedAt?: string | null;
}

/**
 * Drops rows that have not fully synced yet, restores the original creation time of
 * imported rows and translates old idea statuses. The oldest row comes first.
 */
export const toRows = <T extends TableName>(table: T, rows: ReadonlyArray<RawRow>): RowOf<T>[] => {
  const required = requiredColumns[table];
  return rows
    .filter((row) => {
      const values = row as unknown as Record<string, unknown>;
      return required.every((column) => values[column] !== null && values[column] !== undefined);
    })
    .map((row) => ({
      ...row,
      ...(table === "idea" && fromStoredIdea(row as unknown as StoredIdeaState)),
      createdAt: row.importedCreatedAt ?? row.createdAt,
    }))
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)) as unknown as RowOf<T>[];
};

export type Idea = RowOf<"idea">;
export type Question = RowOf<"question">;
export type Comment = RowOf<"comment">;
export type IdeaComment = RowOf<"ideaComment">;
export type GlossaryTerm = RowOf<"glossaryTerm">;
export type Conflict = RowOf<"conflict">;
export type VerificationItem = RowOf<"verificationItem">;
export type Proposal = RowOf<"proposal">;
export type AnalysisReport = RowOf<"analysisReport">;
export type TechnologyItem = RowOf<"technologyItem">;
export type Attachment = RowOf<"attachment">;
export type AttachmentChunk = RowOf<"attachmentChunk">;
export type JobLog = RowOf<"jobLog">;
export type Setting = RowOf<"setting">;
export type Credential = RowOf<"credential">;
