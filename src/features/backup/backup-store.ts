import type { Db } from "@/db/evolu";
import { loadAllRows } from "@/db/queries";
import { toFlag } from "@/db/values";
import {
  BACKUP_TABLES,
  createBackup,
  previewImport,
  toImportValues,
  type Backup,
  type ImportPreview,
} from "./backup";

const loadBackupTables = async (db: Db) =>
  new Map(
    await Promise.all(
      BACKUP_TABLES.map(async (table) => [table, await loadAllRows(db, table)] as const),
    ),
  );

export const exportBackup = async (db: Db): Promise<Backup> =>
  createBackup(await loadBackupTables(db), new Date().toISOString());

export const loadImportPreview = async (db: Db, backup: Backup): Promise<ImportPreview[]> => {
  const tables = await loadBackupTables(db);
  return previewImport(
    backup,
    new Map([...tables].map(([table, rows]) => [table, new Set(rows.map(({ id }) => id))])),
  );
};

/** Writes rows under their original ids, so a repeated import does not create copies. */
export const importBackup = (db: Db, { tables }: Backup): number => {
  let imported = 0;
  for (const table of BACKUP_TABLES) {
    for (const row of tables[table] ?? []) {
      const values = toImportValues(table, row);
      if (!values) continue;
      // The values passed the schema of this table, which TypeScript cannot follow per table.
      db.upsert(table, { ...values, isDeleted: toFlag(false) } as never);
      imported += 1;
    }
  }
  return imported;
};
