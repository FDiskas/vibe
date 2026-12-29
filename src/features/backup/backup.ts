import { z } from "zod";
import { Schema, type TableName } from "@/db/schema";

const BACKUP_FORMAT = "vibe-idejos-backup";
const BACKUP_VERSION = 1;

type BackupTable = Exclude<TableName, "credential">;

/** Typed as a full record, so a new table cannot be forgotten. Credentials never get in. */
const BACKUP_TABLE_LABELS: Record<BackupTable, string> = {
  idea: "Idėjos",
  question: "Klausimai",
  comment: "Klausimų komentarai",
  ideaComment: "Idėjų komentarai",
  glossaryTerm: "Žodyno terminai",
  conflict: "Prieštaravimai",
  verificationItem: "Tikrinimo punktai",
  proposal: "Pasiūlymai",
  analysisReport: "Analizės",
  technologyItem: "Technologijų pasiūlymai",
  attachment: "Priedai",
  attachmentChunk: "Priedų dalys",
  jobLog: "Fono darbų įrašai",
  setting: "Nustatymai",
  priceSnapshot: "Modelių kainų istorija",
};
export const BACKUP_TABLES = Object.keys(BACKUP_TABLE_LABELS) as BackupTable[];
export const backupTableLabel = (table: BackupTable): string => BACKUP_TABLE_LABELS[table];

const rowSchema = z.looseObject({ id: z.string(), createdAt: z.string() });
export type BackupRow = z.infer<typeof rowSchema>;

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  tables: z.partialRecord(z.enum(BACKUP_TABLES), z.array(rowSchema)),
});
export type Backup = z.infer<typeof backupSchema>;

export const createBackup = (
  rowsByTable: ReadonlyMap<BackupTable, ReadonlyArray<object>>,
  exportedAt: string,
): Backup => ({
  format: BACKUP_FORMAT,
  version: BACKUP_VERSION,
  exportedAt,
  tables: Object.fromEntries(
    BACKUP_TABLES.map((table) => [
      table,
      (rowsByTable.get(table) ?? []).map((row) => pickColumns(table, row)),
    ]),
  ),
});

const pickColumns = (table: BackupTable, row: object): BackupRow => {
  const { createdAt, importedCreatedAt: _, ...values } = row as Record<string, unknown>;
  const columns = Object.keys(Schema[table]);
  return rowSchema.parse({
    ...Object.fromEntries(Object.entries(values).filter(([key]) => columns.includes(key))),
    createdAt,
  });
};

export const parseBackup = (text: string): Backup | null => {
  try {
    const parsed = backupSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

interface ColumnValidator {
  readonly "~standard": {
    readonly validate: (value: unknown) => { readonly issues?: unknown } | Promise<unknown>;
  };
}

const isValidColumn = (validator: ColumnValidator, value: unknown): boolean => {
  const result = validator["~standard"].validate(value);
  return !(result instanceof Promise) && !("issues" in result && result.issues);
};

/** Returns the values to write, or null when the row does not fit this app's schema. */
export const toImportValues = (
  table: BackupTable,
  row: BackupRow,
): Record<string, unknown> | null => {
  const validators = Object.entries(Schema[table]) as unknown as Array<[string, ColumnValidator]>;
  const values: Record<string, unknown> = {
    ...row,
    importedCreatedAt: row.createdAt,
  };
  const result: Record<string, unknown> = {};
  for (const [column, validator] of validators) {
    const value = values[column] ?? null;
    if (!isValidColumn(validator, value)) return null;
    result[column] = value;
  }
  return result;
};

export interface ImportPreview {
  readonly table: BackupTable;
  readonly added: number;
  readonly replaced: number;
  readonly invalid: number;
}

export const previewImport = (
  { tables }: Backup,
  existingIds: ReadonlyMap<BackupTable, ReadonlySet<string>>,
): ImportPreview[] =>
  BACKUP_TABLES.map((table) => {
    const rows = tables[table] ?? [];
    const valid = rows.filter((row) => toImportValues(table, row) !== null);
    const replaced = valid.filter(({ id }) => existingIds.get(table)?.has(id)).length;
    return {
      table,
      added: valid.length - replaced,
      replaced,
      invalid: rows.length - valid.length,
    };
  }).filter(({ added, replaced, invalid }) => added + replaced + invalid > 0);
